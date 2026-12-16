// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-standard-fee-screenshots.mjs
import { check } from './lib/settings-mock-kit.mjs';
import { jsonReply, shellApis } from './lib/settings-mock-kit.mjs';
import { runScreenSuite } from './lib/screen-suite.mjs';

const CLASSES = [{ name: 'Grade 1', sequenceNo: 1, status: 'ACTIVE' }, { name: 'Grade 2', sequenceNo: 2, status: 'ACTIVE' }];
const HEADS = [
  { definitionKey: 'TUITION', payload: { label: 'Tuition Fee', frequency: 'M' } },
  { definitionKey: 'ANNUAL', payload: { label: 'Annual Fee', frequency: 'Y' } },
];
const STRUCTURES = CLASSES.map((c, i) => ({
  definitionKey: `STD_${i + 1}`,
  payload: {
    definitionKey: `STD_${i + 1}`,
    eligibility: { classSection: c.name, academicSessionId: '2025-26' },
    lines: [{ headKey: 'TUITION', amount: 1000 * (i + 1), frequency: 'M', active: true }, { headKey: 'ANNUAL', amount: 5000, frequency: 'Y', active: true }],
  },
}));

const PATH = '/admin/finance-workspace?tab=structure';

runScreenSuite({
  slug: 'standard-fee',
  path: PATH,
  newState: () => ({ puts: [] }),
  async mock(page, state) {
    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (shellApis(route, url)) return;
      await new Promise((r) => setTimeout(r, 700));
      if (url.includes('/api/academic/classes')) return jsonReply(route, CLASSES);
      if (url.includes('/api/academic/class-catalog')) return jsonReply(route, []);
      if (url.includes('/api/fee/finance/heads')) return jsonReply(route, HEADS);
      if (url.includes('/api/fee/finance/structures')) return jsonReply(route, state.structures ?? STRUCTURES);
      if (url.includes('/api/fee/finance/standard-fees') && method === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push(body);
        if (state.failSave) return jsonReply(route, { success: false, message: 'Tuition cannot be lower than last year', data: null }, 400);
        // Reflect the saved amounts so the reload after Save shows them.
        state.structures = STRUCTURES.map((s, i) => ({
          ...s,
          payload: { ...s.payload, lines: body.classes[i].lines.map((l) => ({ ...l, frequency: 'M' })) },
        }));
        return jsonReply(route, { message: 'Saved. Fee receipts and dues already recorded are unchanged.' });
      }
      if (url.includes('/api/config/')) return jsonReply(route, {});
      return jsonReply(route, []);
    });
  },
  ready: (page) => page.getByText('Tuition Fee').first().waitFor({ timeout: 25000 }),
  edit: async (page) => {
    await page.locator('input[type=number]').first().fill('1500');
  },
  read: (page) => page.locator('input[type=number]').first().inputValue(),
  original: '1000',
  edited: '1500',
  expectCount: 1,
  oldSave: (page) => page.getByRole('button', { name: 'Save fee structure' }).click(),
  failSave: (state, on) => (state.failSave = on),
  failText: 'Tuition cannot be lower than last year',
  contextText: 'whole school',
  extra: async (page) => {
    // Switching to another Finance tab with edits asks first; the same route, so this needs the query-change guard.
    await page.locator('input[type=number]').first().fill('1700');
    await page.waitForTimeout(300);
    const other = page.locator('a[href*="finance-workspace"][href*="tab="]:not([href*="tab=structure"])').first();
    check((await other.count()) === 1, 'the workspace offers another tab link');
    await other.click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 5000 });
    await dialog.getByRole('button', { name: /stay/i }).click();
    await page.waitForTimeout(400);
    check(page.url().includes('tab=structure') && (await page.locator('input[type=number]').first().inputValue()) === '1700', 'staying keeps the grid and the edit');
    await other.click();
    await dialog.waitFor({ timeout: 5000 });
    await dialog.getByRole('button', { name: /leave/i }).click();
    await page.waitForTimeout(800);
    check(!page.url().includes('tab=structure'), 'leaving after confirm switches the tab');
    // A clean grid switches tabs without asking.
    await page.goBack();
    await page.waitForTimeout(1200);
    await page.locator('a[href*="finance-workspace"][href*="tab="]:not([href*="tab=structure"])').first().click();
    await page.waitForTimeout(600);
    check((await dialog.count()) === 0 && !page.url().includes('tab=structure'), 'a clean grid switches tabs without asking');
  },
}).catch((e) => { console.error(e); process.exit(1); });
