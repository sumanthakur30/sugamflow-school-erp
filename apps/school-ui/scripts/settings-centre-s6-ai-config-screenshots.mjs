// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-ai-config-screenshots.mjs
import { jsonReply, shellApis } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const FLAGS = { chatbot: true, assistant: false, autoGrade: false, futureSwitch: true };

runScreenSuite({
  slug: 'ai-config',
  path: '/admin/ai',
  newState: () => ({ puts: [] }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      if (shellApis(route, url)) return;
      if (url.includes('/api/config/ui/ai')) {
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          state.puts.push(body);
          if (state.failSave) return jsonReply(route, { success: false, message: 'AI limits do not allow this', data: null }, 400);
          return jsonReply(route, body);
        }
        return jsonReply(route, FLAGS);
      }
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => page.getByText('chatbot').first().waitFor({ timeout: 20000 }),
  edit: async (page) => {
    await page.locator('input[type=checkbox]').nth(1).setChecked(true);
    await page.locator('input[type=checkbox]').nth(0).setChecked(false);
  },
  read: async (page) => String(await page.locator('input[type=checkbox]').nth(1).isChecked()),
  original: 'false',
  edited: 'true',
  expectCount: 2,
  oldSave: (page) => page.getByRole('button', { name: 'Save', exact: true }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'AI limits do not allow this',
  contextText: 'whole school',
}).catch((e) => { console.error(e); process.exit(1); });
