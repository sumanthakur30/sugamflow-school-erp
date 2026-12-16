// Mocked-API screenshots and checks for Language & regional formats (S6).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-localization-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const LOCALE = {
  id: 3, version: 5, language: 'en', currency: 'INR', dateFormat: 'dd/MM/yyyy', timeFormat: 'hh:mm a', timeZone: 'Asia/Kolkata',
  academicYearFormat: 'YYYY-YY', marksFormat: '0.0', gradeSystem: 'CBSE', numberFormat: 'en-IN', addressFormat: 'default', paperSize: 'A4', futureKey: 'keep-me',
};

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/localization')) {
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push(body);
        if (state.failSave) return jsonReply(route, { success: false, message: 'Time zone is not recognised', data: null }, 400);
        return jsonReply(route, body);
      }
      if (state.failLoad) return jsonReply(route, { success: false, message: 'Localization service is unavailable', data: null }, 503);
      return jsonReply(route, LOCALE);
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ puts: [] });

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
  await page.goto(`${base}/admin/localization`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Language', { exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-localization-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-localization-after-${name}.png`);
  await page.context().close();
}

async function edit(page) {
  await page.getByLabel('Currency').fill('USD');
  await page.getByLabel('Paper Size').selectOption('Letter');
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await edit(pb);
  await pb.getByRole('button', { name: 'Save', exact: true }).click();
  await pb.waitForTimeout(700);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await edit(pa);
  await pa.getByRole('button', { name: 'Save changes' }).click();
  await pa.waitForTimeout(700);
  check(sb.puts.length === 1 && sa.puts.length === 1, 'one save request from each screen');
  check(JSON.stringify(sb.puts[0]) === JSON.stringify(sa.puts[0]), 'the saved body is identical on the old and new screen');
  check(sa.puts[0].futureKey === 'keep-me', 'unknown keys are preserved');
  await pb.context().close();
  await pa.context().close();

  // Old screen when the load fails: nothing at all.
  const fb = { puts: [], failLoad: true };
  const pf = await newPage(sizes[0][1], fb);
  await pf.goto(`${before.base}/admin/localization`, { waitUntil: 'domcontentloaded' });
  await pf.waitForTimeout(2500);
  await shot(pf, 's6-localization-load-error-before-desktop.png');
  await pf.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const save = page.getByRole('button', { name: 'Save changes' });
  const bar = page.locator('sf-settings-save-bar');
  check((await page.getByRole('button', { name: /^Save/ }).count()) === 1, 'one Save button on the screen');
  check(await save.isDisabled(), 'Save is disabled until something changes');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('Main Campus'), 'context bar names the campus');
  await page.getByLabel('Currency').hover();
  await edit(page);
  check((await bar.innerText()).includes('2 unsaved changes'), 'save bar counts two unsaved changes');
  await shot(page, 's6-localization-unsaved-desktop.png');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await page.getByLabel('Currency').inputValue()) === 'INR' && (await page.getByLabel('Paper Size').inputValue()) === 'A4', 'Cancel restores the stored values');

  await edit(page);
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-localization-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/localization') && (await page.getByLabel('Currency').inputValue()) === 'USD', 'staying keeps the screen and the edits');

  state.failSave = true;
  await save.click();
  await page.waitForTimeout(700);
  check((await bar.innerText()).includes('Time zone is not recognised'), 'server message shows in the save bar');
  check((await page.getByLabel('Currency').inputValue()) === 'USD', 'typed value is kept after a failed save');
  await shot(page, 's6-localization-save-error-desktop.png');
  state.failSave = false;
  await save.click();
  await page.waitForTimeout(700);
  check((await bar.innerText()).includes('saved') && await save.isDisabled(), 'saved state disables Save');
  await shot(page, 's6-localization-saved-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

// New: a failed load says so and offers a retry.
{
  const state = { puts: [], failLoad: true };
  const page = await newPage(sizes[0][1], state);
  await page.goto(`${after.base}/admin/localization`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Localization service is unavailable').waitFor({ timeout: 20000 });
  check(await page.getByRole('button', { name: 'Try again' }).isVisible(), 'a failed load shows the server message and a Try again button');
  await shot(page, 's6-localization-load-error-after-desktop.png');
  state.failLoad = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.getByLabel('Currency').waitFor({ timeout: 8000 });
  check(true, 'Try again loads the form');
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
