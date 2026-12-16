// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-compliance-profile-screenshots.mjs
import { jsonReply, shellApis } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const PROFILE = {
  id: 1, organizationId: 'demo-school', boardCode: 'CBSE', activePackKey: 'CBSE-2026.1', schoolName: 'Demo Public School', affiliationNumber: '1234567',
  schoolCode: '55001', udisePlus: '27010101001', diseCode: '', addressLine: '1 School Road', city: 'Pune', stateCode: 'MH', pincode: '411001',
  principalName: 'A. Sharma', principalMobile: '9800000000', principalEmail: 'principal@demo.school', schoolPhone: '020-1234567', schoolEmail: 'office@demo.school',
  bankAccountName: 'Demo Trust', bankAccountNumber: '000111222', bankIfsc: 'HDFC0000001', trustSocietyName: 'Demo Education Trust', recognitionDetails: 'Recognised 2001', infrastructureNotes: 'Notes kept',
};
const BOARDS = [{ code: 'CBSE', name: 'CBSE' }, { code: 'ICSE', name: 'ICSE' }];
const PACKS = [
  { packKey: 'CBSE-2026.1', title: 'CBSE 2026', boardCode: 'CBSE' },
  { packKey: 'ICSE-2026.1', title: 'ICSE 2026', boardCode: 'ICSE' },
];
const field = (page, name) => page.locator(`[formcontrolname=${name}]`);

runScreenSuite({
  slug: 'compliance-profile',
  path: '/admin/compliance/profile',
  newState: () => ({ puts: [] }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      if (shellApis(route, url)) return;
      if (url.includes('/api/compliance/boards')) return jsonReply(route, BOARDS);
      if (url.includes('/api/compliance/packs')) return jsonReply(route, PACKS);
      if (url.includes('/api/compliance/profile')) {
        if (route.request().method() === 'PUT') {
          const body = route.request().postDataJSON();
          state.puts.push(body);
          if (state.failSave) return jsonReply(route, { success: false, message: 'UDISE+ code is not valid', data: null }, 400);
          return jsonReply(route, { ...PROFILE, ...body, profileCompletenessPercent: 88 });
        }
        if (state.failLoad) return jsonReply(route, { success: false, message: 'Compliance service is unavailable', data: null }, 503);
        return jsonReply(route, PROFILE);
      }
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => field(page, 'schoolName').waitFor({ timeout: 20000 }),
  edit: async (page) => {
    await field(page, 'city').fill('Nagpur');
    await field(page, 'principalName').fill('B. Verma');
  },
  read: (page) => field(page, 'city').inputValue(),
  original: 'Pune',
  edited: 'Nagpur',
  expectCount: 2,
  oldSave: (page) => page.getByRole('button', { name: 'Save profile' }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'UDISE+ code is not valid',
  contextText: 'whole school',
  extra: async (page, state, { after, open, newPage, shot }) => {
    const { check } = await import('./lib/settings-mock-kit.mjs');
    check(state.puts.length >= 1 && state.puts.at(-1).bankAccountNumber === '000111222' && state.puts.at(-1).infrastructureNotes === 'Notes kept', 'fields not shown on the form are still sent back unchanged');
    await page.locator('select[formcontrolname=boardCode]').selectOption('ICSE');
    await page.waitForTimeout(300);
    check((await page.locator('sf-settings-save-bar').innerText()).includes('2 unsaved changes'), 'changing the board counts the board and the pack it switches to');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(300);
    check((await page.locator('select[formcontrolname=boardCode]').inputValue()) === 'CBSE', 'Cancel restores the board');
    const p2 = await newPage((await import('./lib/settings-mock-kit.mjs')).sizes[0][1], { puts: [], failLoad: true });
    await p2.goto(`${after.base}/admin/compliance/profile`, { waitUntil: 'domcontentloaded' });
    await p2.locator('sf-settings-error-state').waitFor({ timeout: 20000 });
    check((await p2.locator('sf-settings-error-state').innerText()).includes('Compliance service is unavailable'), 'a load failure shows the error and hides the form');
    check((await p2.locator('[formcontrolname=schoolName]').count()) === 0, 'no editable blank form is offered after a failed load');
    await shot(p2, 's6-compliance-profile-load-error-desktop.png');
    await p2.context().close();
  },
}).catch((e) => { console.error(e); process.exit(1); });
