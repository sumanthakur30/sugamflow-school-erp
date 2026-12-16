// Mocked-API screenshots and checks for Campuses (S6; per-card saves, no single save bar).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-campuses-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const BRANCHES = [
  { branchKey: 'main', name: 'Main Campus', code: 'MAIN', city: 'Pune', address: '1 School Road', status: 'ACTIVE', isDefault: true, organizationId: 'demo-school' },
  { branchKey: 'north', name: 'North Campus', code: 'NORTH', city: 'Nashik', address: '', status: 'ACTIVE', isDefault: false, organizationId: 'demo-school' },
];

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/api/config/branches/bootstrap')) {
      return jsonReply(route, { featureEnabled: true, canAdd: true, canManage: true, maxBranches: 5, branchCount: state.branches.length, currentBranchKey: 'main', branches: state.branches });
    }
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/branches')) {
      if (method === 'POST') {
        const body = route.request().postDataJSON();
        state.writes.push({ method, url: 'branches', body });
        if (state.failWrite) return jsonReply(route, { success: false, message: 'Branch key already exists', data: null }, 409);
        state.branches = [...state.branches, { ...body, status: 'ACTIVE', isDefault: !!body.isDefault }];
        return jsonReply(route, body);
      }
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        const key = url.split('/api/config/branches/')[1];
        state.writes.push({ method, url: key, body });
        if (state.failWrite) return jsonReply(route, { success: false, message: 'Code must be unique', data: null }, 400);
        state.branches = state.branches.map((b) => (b.branchKey === key ? { ...b, ...body } : b));
        return jsonReply(route, body);
      }
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ writes: [], branches: structuredClone(BRANCHES) });

async function newPage(viewport, state, record = false) {
  const opts = { viewport };
  if (record && videoDir) opts.recordVideo = { dir: videoDir, size: viewport };
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  if (record) await page.addInitScript(CURSOR_SCRIPT);
  await seedSession(page);
  await mockApis(page, state);
  return page;
}
const shot = (page, name) => page.screenshot({ path: join(outDir, name) });
async function open(page, base) {
  await page.goto(`${base}/admin/branches`, { waitUntil: 'domcontentloaded' });
  await page.locator('article.branch-card').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}
const card = (page, name) => page.locator('article.branch-card', { hasText: name });

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-campuses-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-campuses-after-${name}.png`);
  await page.context().close();
}

async function actions(page) {
  await card(page, 'North Campus').getByLabel('City').fill('Nagpur');
  await card(page, 'North Campus').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(700);
  await card(page, 'North Campus').getByRole('button', { name: 'Make default' }).click();
  await page.waitForTimeout(700);
  await page.getByLabel('Branch key').fill('south');
  await page.locator('input[name=name]').fill('South Campus');
  await page.getByRole('button', { name: 'Create campus' }).click();
  await page.waitForTimeout(700);
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await actions(pb);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await actions(pa);
  check(sb.writes.length === 3 && sa.writes.length === 3, 'three writes (save, make default, create) from each screen');
  check(JSON.stringify(sb.writes) === JSON.stringify(sa.writes), 'the request bodies are identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const north = card(page, 'North Campus');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  check(await north.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'a card Save is disabled until that card changes');
  await north.getByLabel('City').hover();
  await north.getByLabel('City').fill('Nagpur');
  await north.getByLabel('Name').fill('North Campus 2');
  await page.waitForTimeout(300);
  check((await north.innerText()).includes('2 unsaved changes'), 'the card counts its unsaved changes');
  check(await card(page, 'Main Campus').getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'other cards are not affected');
  await shot(page, 's6-campuses-unsaved-desktop.png');
  await north.getByRole('button', { name: 'Undo' }).click();
  await page.waitForTimeout(300);
  check((await north.getByLabel('City').inputValue()) === 'Nashik', 'Undo restores the saved values');

  await north.getByLabel('City').fill('Nagpur');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-campuses-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/branches') && (await north.getByLabel('City').inputValue()) === 'Nagpur', 'staying keeps the edits');

  state.failWrite = true;
  await north.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(800);
  check((await page.locator('p.error').innerText()).includes('Code must be unique'), 'server message is shown');
  check((await north.getByLabel('City').inputValue()) === 'Nagpur', 'typed value is kept after a failed save');
  await shot(page, 's6-campuses-save-error-desktop.png');
  state.failWrite = false;
  await north.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(900);
  check(await north.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'saved card goes back to no changes');
  await shot(page, 's6-campuses-saved-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
