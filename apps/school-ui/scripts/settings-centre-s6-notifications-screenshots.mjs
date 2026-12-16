// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-notifications-screenshots.mjs
import { check } from './lib/settings-mock-kit.mjs';
import { jsonReply, shellApis } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const ROUTING = [
  { event: 'ADMISSION', enabled: true, channels: ['IN_APP'], source: 'DEFAULT' },
  { event: 'ATTENDANCE', enabled: true, channels: ['IN_APP', 'SMS'], source: 'SCHOOL' },
  { event: 'FEES', enabled: false, channels: ['IN_APP'], source: 'DEFAULT' },
];

const sms = (page) => page.locator('button.channel-toggle', { hasText: 'SMS' });

runScreenSuite({
  slug: 'notifications',
  path: '/admin/notifications',
  newState: () => ({ puts: [], routing: structuredClone(ROUTING) }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      if (shellApis(route, url)) return;
      if (url.includes('/api/school/notification-config/channels')) return jsonReply(route, ['IN_APP', 'SMS', 'WHATSAPP', 'EMAIL']);
      if (url.includes('/api/school/notification-config/routing/')) {
        const body = route.request().postDataJSON();
        const event = decodeURIComponent(url.split('/routing/')[1]);
        state.puts.push({ event, body });
        if (state.failSave) return jsonReply(route, { success: false, message: 'SMS provider is not configured', data: null }, 400);
        const row = { event, source: 'SCHOOL', ...body };
        const i = state.routing.findIndex((r) => r.event === event);
        if (i >= 0) state.routing[i] = { ...state.routing[i], ...row };
        return jsonReply(route, row);
      }
      if (url.includes('/api/school/notification-config/routing')) return jsonReply(route, state.routing);
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => page.locator('button.event-item').first().waitFor({ timeout: 20000 }),
  edit: async (page) => {
    if ((await sms(page).getAttribute('aria-pressed')) !== 'true') await sms(page).click();
  },
  read: async (page) => (await sms(page).getAttribute('aria-pressed')),
  original: 'false',
  edited: 'true',
  expectCount: 1,
  oldSave: (page) => page.getByRole('button', { name: 'Save mapping' }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'SMS provider is not configured',
  contextText: 'whole school',
  extra: async (page) => {
    // Picking another event with a draft asks first.
    await page.locator('button.event-item', { hasText: 'ATTENDANCE' }).click();
    await page.waitForTimeout(500);
    check((await page.locator('.editor-head h3').innerText()).trim() === 'ATTENDANCE', 'with no draft, another event opens straight away');
    await page.locator('button.channel-toggle', { hasText: 'WhatsApp' }).click();
    await page.locator('button.event-item', { hasText: 'FEES' }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 5000 });
    await page.screenshot({ path: '/cursor/stores/self/media/settings-centre/s6-notifications-switch-event-confirm-desktop.png' });
    await dialog.getByRole('button', { name: /keep editing/i }).click();
    await page.waitForTimeout(300);
    check((await page.locator('.editor-head h3').innerText()).trim() === 'ATTENDANCE', 'keep editing stays on the event with its draft');
    await page.locator('button.event-item', { hasText: 'FEES' }).click();
    await dialog.getByRole('button', { name: /discard/i }).click();
    await page.waitForTimeout(400);
    check((await page.locator('.editor-head h3').innerText()).trim() === 'FEES', 'discard moves to the other event');
  },
}).catch((e) => { console.error(e); process.exit(1); });
