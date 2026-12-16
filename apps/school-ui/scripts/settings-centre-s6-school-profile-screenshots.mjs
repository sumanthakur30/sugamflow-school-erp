// Mocked-API screenshots and checks for the School Profile screen (S6).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-school-profile-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const PROFILE = {
  id: 7, version: 3, schoolName: 'Demo Public School', schoolTagline: 'Learn well', headerTagline: '', shortSmsName: 'DPS', schoolCode: 'DPS01',
  boardCode: 'CBSE', affiliationNumber: '2130001', udisePlus: '', principalName: 'A. Rao', principalMobile: '9999900000', whatsappNumber: '',
  schoolPhone: '', schoolEmail: 'office@demo.school', websiteUrl: '', schoolMonths: [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3], sessionStartMonth: 4,
  sessionStartDate: '2025-04-01', sessionEndDate: '2026-03-31', activePackKey: 'CBSE-2026.1', customProfileKey: 'keep-me',
};
const SESSIONS = [
  { definitionKey: '2025-26', payload: { definitionKey: '2025-26', name: '2025-26', current: true, schoolMonths: PROFILE.schoolMonths, sessionStartMonth: 4, startDate: '2025-04-01', endDate: '2026-03-31' } },
  { definitionKey: '2026-27', payload: { definitionKey: '2026-27', name: '2026-27', current: false } },
];
const FEE = { moduleKey: 'fee', settings: { sessionStartMonth: 4, lateFee: 25 } };

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (shellApis(route, url)) return;
    if (url.includes('/api/compliance/profile')) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push({ url: 'profile', body });
        if (state.failProfile) return jsonReply(route, { success: false, message: 'Short name is taken', data: null }, 400);
        state.profile = body;
        return jsonReply(route, body);
      }
      return jsonReply(route, state.profile);
    }
    if (url.includes('/api/student/lifecycle/sessions')) {
      if (method === 'PUT') {
        state.puts.push({ url: 'session', body: route.request().postDataJSON() });
        if (state.failSession) return jsonReply(route, { success: false, message: 'nope', data: null }, 500);
        return jsonReply(route, route.request().postDataJSON());
      }
      return jsonReply(route, SESSIONS);
    }
    if (url.includes('/api/config/modules/fee')) {
      if (method === 'PUT') {
        state.puts.push({ url: 'fee', body: route.request().postDataJSON() });
        return jsonReply(route, route.request().postDataJSON());
      }
      return jsonReply(route, FEE);
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ puts: [], profile: { ...PROFILE } });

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
  await page.goto(`${base}/admin/settings/school-profile`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Full Name').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-school-profile-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-school-profile-after-${name}.png`);
  await page.context().close();
}

async function editAndSave(page, base, isBefore) {
  await open(page, base);
  await page.getByLabel('Full Name').fill('Demo Public School (Main)');
  await page.getByLabel('Phone Number (School)').fill('0120123456');
  if (isBefore) await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  else await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForTimeout(900);
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await editAndSave(pb, before.base, true);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await editAndSave(pa, after.base, false);
  check(sb.puts.length === 3 && sa.puts.length === 3, 'three save requests (profile, fee, session) from each screen');
  check(JSON.stringify(sb.puts) === JSON.stringify(sa.puts), 'the saved bodies are identical on the old and new screen');
  check(sa.puts[0].body.customProfileKey === 'keep-me' && sa.puts[0].body.id === 7, 'unknown profile keys are preserved');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const save = page.getByRole('button', { name: 'Save changes' });
  check((await page.getByRole('button', { name: /^Save/ }).count()) === 1, 'one Save button on the screen');
  check(await save.isDisabled(), 'Save is disabled until something changes');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  await page.getByLabel('Full Name').hover();
  await page.getByLabel('Full Name').fill('Demo Public School (Main)');
  await page.getByLabel('Phone Number (School)').fill('0120123456');
  check((await page.locator('sf-settings-save-bar').innerText()).includes('2 unsaved changes'), 'save bar counts two unsaved changes');

  // Changing the session moves the derived dates but counts as one change.
  await page.getByLabel('Current Session').selectOption('2026-27');
  await page.waitForTimeout(300);
  check((await page.locator('sf-settings-save-bar').innerText()).includes('3 unsaved changes'), 'a session change counts once, not once per derived date');
  await shot(page, 's6-school-profile-unsaved-desktop.png');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await page.getByLabel('Full Name').inputValue()) === 'Demo Public School', 'Cancel restores the stored value');
  check(await save.isDisabled(), 'Save is disabled again after Cancel');

  await page.getByLabel('Full Name').fill('Changed');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-school-profile-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/settings/school-profile'), 'staying keeps the screen');
  check((await page.getByLabel('Full Name').inputValue()) === 'Changed', 'edits survive "stay"');

  // Required name stops the save before any request.
  await page.getByLabel('Full Name').fill('');
  await save.click();
  await page.waitForTimeout(300);
  check(state.puts.length === 0, 'an empty name is not sent');
  check((await page.locator('sf-settings-save-bar').innerText()).includes('Full name is required'), 'the bar says why');

  // Profile failure keeps typed values.
  state.failProfile = true;
  await page.getByLabel('Full Name').fill('Changed again');
  await save.click();
  await page.waitForTimeout(800);
  check((await page.locator('sf-settings-save-bar').innerText()).includes('Short name is taken'), 'server message shows in the save bar');
  check((await page.getByLabel('Full Name').inputValue()) === 'Changed again', 'typed value is kept after a failed save');
  await shot(page, 's6-school-profile-save-error-desktop.png');

  // Profile saved but the session date update failed: now said out loud.
  state.failProfile = false;
  state.failSession = true;
  state.puts.length = 0;
  await save.click();
  await page.waitForTimeout(900);
  const barText = await page.locator('sf-settings-save-bar').innerText();
  check(barText.includes('School profile saved, but the session dates could not be updated'), 'a failed side save is reported, not hidden');
  check(!(await save.isDisabled()), 'Save stays enabled so the retry is possible');
  await shot(page, 's6-school-profile-partial-save-desktop.png');

  state.failSession = false;
  await page.getByLabel('Full Name').fill('Final name');
  await save.click();
  await page.waitForTimeout(900);
  check((await page.locator('sf-settings-save-bar').innerText()).includes('Saved'), 'save bar confirms the save');
  check(await save.isDisabled(), 'Save is disabled again after saving');
  await shot(page, 's6-school-profile-saved-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
