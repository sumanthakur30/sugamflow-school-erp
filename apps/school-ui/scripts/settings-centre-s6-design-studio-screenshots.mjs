// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-design-studio-screenshots.mjs
import { check } from './lib/settings-mock-kit.mjs';
import { jsonReply, shellApis } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const THEME = {
  organizationId: 'demo-school', version: 3,
  branding: { schoolName: 'Demo School', schoolLogo: '', customBrandKey: 'keep-me' },
  colors: { primary: '#176B45', secondary: '#405549', accent: '#d97706' },
  typography: {}, loginScreen: { admissionBanner: true }, dashboard: {},
};

runScreenSuite({
  slug: 'design-studio',
  path: '/admin/design-studio',
  newState: () => ({ puts: [], published: 0 }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (url.includes('/api/config/design-studio/theme/publish')) {
        state.published += 1;
        return jsonReply(route, { ...THEME, version: 4 });
      }
      if (url.includes('/api/config/design-studio/theme')) {
        if (method === 'PUT') {
          const body = route.request().postDataJSON();
          state.puts.push(body);
          if (state.failSave) return jsonReply(route, { success: false, message: 'x', data: null }, 500);
          state.saved = body;
          return jsonReply(route, body);
        }
        return jsonReply(route, state.saved ?? THEME);
      }
      if (shellApis(route, url)) return;
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => page.getByText('Admission Banner').first().waitFor({ timeout: 20000 }),
  edit: async (page) => {
    const box = page.locator('.toggle', { hasText: 'Admission Banner' }).locator('input[type=checkbox]');
    await box.setChecked(false);
    await page.getByLabel('Video Background URL').fill('https://cdn.example/school.mp4');
  },
  read: (page) => page.getByLabel('Video Background URL').inputValue(),
  original: '',
  edited: 'https://cdn.example/school.mp4',
  expectCount: 2,
  oldSave: (page) => page.getByRole('button', { name: 'Save Draft' }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'Could not save colors',
  contextText: 'Main Campus',
  extra: async (page, state) => {
    // A colour edit previews live; leaving and discarding puts the saved colour back.
    const cssPrimary = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sf-primary').trim().toLowerCase());
    const saved = await cssPrimary();
    await page.locator('input[type=color]').nth(1).fill('#1d4ed8');
    await page.waitForTimeout(400);
    const previewed = await cssPrimary();
    console.log('saved', saved, 'previewed', previewed);
    check(previewed !== saved, 'a colour edit previews live');
    await page.locator('a[href="/admin/dashboard"]').first().click();
    const dlg = page.getByRole('alertdialog');
    await dlg.waitFor({ timeout: 5000 });
    await dlg.getByRole('button', { name: /leave|discard|yes|ok/i }).first().click();
    await page.waitForTimeout(800);
    check(!page.url().includes('/admin/design-studio'), 'leaving after confirm goes to the dashboard');
    check((await cssPrimary()) === saved, 'the unsaved colour preview is reverted after leaving');
    await page.goBack();
    await page.waitForTimeout(1200);
    // Publish is only offered once the draft is saved.
    const publish = page.getByRole('button', { name: 'Publish' });
    check(!(await publish.isDisabled()), 'Publish is available when the draft is saved');
    await page.getByLabel('Video Background URL').fill('https://cdn.example/other.mp4');
    await page.waitForTimeout(300);
    check(await publish.isDisabled(), 'Publish is disabled while there are unsaved changes');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(300);
    await publish.click();
    await page.waitForTimeout(600);
    check(state.published === 1, 'Publish sends one request');
  },
}).catch((e) => { console.error(e); process.exit(1); });
