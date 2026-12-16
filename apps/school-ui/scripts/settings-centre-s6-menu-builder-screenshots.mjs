// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-menu-builder-screenshots.mjs
import { check, jsonReply, shellApis, sizes } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const node = (id, label, route, order, children = []) => ({ id, label, icon: '', route, order, visible: true, roles: [], requiredFeatureFlags: [], branchIds: [], children });
const MENU = [
  node('students', 'Students', '/admin/students', 1, [node('students_list', 'All students', '/admin/students', 1)]),
  node('fees', 'Fees', '/admin/fees', 2),
  node('reports', 'Reports', '/admin/reports', 3),
];

runScreenSuite({
  slug: 'menu-builder',
  path: '/admin/menus',
  newState: () => ({ puts: [] }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/api/config/menus')) {
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          state.puts.push(body);
          if (state.failSave) return jsonReply(route, { success: false, message: 'Menu ids must be unique', data: null }, 400);
          state.saved = body;
          return jsonReply(route, body);
        }
        if (state.failLoad) return jsonReply(route, { success: false, message: 'Menu service is unavailable', data: null }, 503);
        return jsonReply(route, state.saved ?? MENU);
      }
      if (shellApis(route, url)) return;
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => page.locator('.editor-row').first().waitFor({ timeout: 20000 }),
  edit: async (page) => {
    await page.locator('.editor-row').first().click();
    await page.locator('input[name=label]').fill('Pupils');
    await page.locator('.editor-row', { hasText: 'Fees' }).first().click();
    await page.locator('input[name=label]').fill('Fee desk');
  },
  read: (page) => page.locator('.editor-row').first().locator('strong').innerText(),
  original: 'Students',
  edited: 'Pupils',
  expectCount: 2,
  oldSave: (page) => page.getByRole('button', { name: 'Save menu tree' }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'Menu ids must be unique',
  contextText: 'whole school',
  extra: async (page, state, { after, newPage, shot }) => {
    await page.locator('.editor-row', { hasText: 'Reports' }).first().click();
    await page.getByRole('button', { name: 'Remove node' }).click();
    await page.waitForTimeout(300);
    check((await page.locator('sf-settings-save-bar').innerText()).includes('1 unsaved change'), 'removing a node counts as an unsaved change');
    check((await page.getByRole('button', { name: 'Save changes' }).isEnabled()), 'Save stays reachable after removing a node (the old Save button was hidden with no node selected)');
    const p2 = await newPage(sizes[0][1], { puts: [], failLoad: true });
    await p2.goto(`${after.base}/admin/menus`, { waitUntil: 'domcontentloaded' });
    await p2.locator('sf-settings-error-state').waitFor({ timeout: 20000 });
    check((await p2.locator('sf-settings-error-state').innerText()).includes('Menu service is unavailable'), 'a load failure shows the error state with retry');
    await shot(p2, 's6-menu-builder-load-error-desktop.png');
    await p2.context().close();
  },
}).catch((e) => { console.error(e); process.exit(1); });
