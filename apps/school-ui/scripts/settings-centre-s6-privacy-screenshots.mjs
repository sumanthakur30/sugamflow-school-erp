// Mocked-API screenshots and checks for Student privacy (S6; action screen, no save bar).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-privacy-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const PURPOSES = [
  { purposeCode: 'SERVICE_MESSAGES', legalGround: 'Legitimate use', description: 'Fee receipts and attendance alerts.', withdrawable: false, allowed: true },
  { purposeCode: 'EVENT_UPDATES', legalGround: 'Consent', description: 'Optional event and newsletter updates.', withdrawable: true, allowed: true },
];
const REQUESTS = [{ id: 'r1', requestNumber: 'PR-0001', dataCategory: 'STUDENT', subjectLabel: 'ADM-0001', requestType: 'ACCESS', status: 'OPEN', actionTaken: 'NONE' }];

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (shellApis(route, url)) return;
    if (url.includes('/api/student/privacy/notice')) return jsonReply(route, { noticeCode: 'PN', version: 'v1', title: 'How we use student data', body: 'We keep student records to run the school.' });
    if (url.includes('/api/student/privacy/purposes')) return jsonReply(route, PURPOSES);
    if (url.includes('/api/student/privacy/requests/organization')) return jsonReply(route, REQUESTS);
    if (method === 'POST' && url.includes('/api/student/privacy/')) {
      state.posts.push({ url: url.split('/api/')[1], body: route.request().postDataJSON() });
      return jsonReply(route, {});
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ posts: [] });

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
const shot = (page, name) => page.screenshot({ path: join(outDir, name), fullPage: false });
async function open(page, base) {
  await page.goto(`${base}/admin/privacy`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Record a request').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-privacy-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-privacy-after-${name}.png`);
  await page.context().close();
}

async function actions(page, withConfirm) {
  await page.getByLabel('Admission or parent reference').fill('ADM-0042');
  await page.getByLabel('Note').fill('Parent asked for a copy of the record.');
  await page.getByRole('button', { name: 'Save request' }).click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Allow updates' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Withdraw updates' }).click();
  if (withConfirm) {
    await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
  }
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Mark recorded' }).click();
  await page.waitForTimeout(500);
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await actions(pb, false);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await actions(pa, true);
  check(sb.posts.length === 4 && sa.posts.length === 4, 'four actions send four requests from each screen');
  check(JSON.stringify(sb.posts) === JSON.stringify(sa.posts), 'the request bodies are identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  await page.getByRole('button', { name: 'Withdraw updates' }).hover();
  await page.getByRole('button', { name: 'Withdraw updates' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-privacy-withdraw-confirm-desktop.png');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check(state.posts.length === 0, 'cancelling the withdraw confirm sends nothing');

  await page.getByLabel('Admission or parent reference').fill('ADM-0042');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-privacy-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/privacy') && (await page.getByLabel('Admission or parent reference').inputValue()) === 'ADM-0042', 'a typed request survives "stay"');
  await page.getByRole('button', { name: 'Save request' }).click();
  await page.waitForTimeout(600);
  check(state.posts.length === 1 && (await page.getByLabel('Admission or parent reference').inputValue()) === '', 'sending the request clears the form');
  await shot(page, 's6-privacy-recorded-desktop.png');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(800);
  check(!page.url().includes('/admin/privacy'), 'leaving with an empty form needs no confirmation');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
