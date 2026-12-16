// Mocked-API screenshots and checks for the Attendance Settings screen (S6).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-attendance-settings-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const STORED = {
  enableAttendanceRules: true, punchInTime: '08:00', punchOutTime: '15:00', punchOutMinGapMinutes: 5,
  lateTitle: 'Late mark', markLateAfter: '08:15', halfDayTitle: 'Half Day', markHalfDayAfter: '11:00',
  autoAbsentStudentAfter: '10:00', autoAbsentStaffAfter: '', rosterNotificationChannels: ['SMS', 'IN_APP'],
  notifyStudentEnabled: false, notifyParentEnabled: true, notifyStaffEnabled: false, absentAutoAlert: true, notifyOnRosterSubmit: true,
  customSchoolKey: 'keep-me',
};

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/modules/attendance')) {
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push(body);
        if (state.failSave) return jsonReply(route, { success: false, message: 'Mark Late After must be before Half Day', data: null }, 400);
        state.settings = body.settings;
        return jsonReply(route, { moduleKey: 'attendance', settings: body.settings });
      }
      return jsonReply(route, { moduleKey: 'attendance', settings: state.settings });
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ puts: [], settings: { ...STORED } });

async function newPage(viewport, state, record = false) {
  const ctxOpts = { viewport };
  if (record && videoDir) ctxOpts.recordVideo = { dir: videoDir, size: viewport };
  const context = await browser.newContext(ctxOpts);
  const page = await context.newPage();
  if (record) await page.addInitScript(CURSOR_SCRIPT);
  await seedSession(page);
  await mockApis(page, state);
  return page;
}
const shot = (page, name) => page.screenshot({ path: join(outDir, name) });
async function open(page, base) {
  await page.goto(`${base}/admin/attendance/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Punch In Time', exact: false }).first().waitFor({ timeout: 1 }).catch(() => {});
  await page.getByLabel('Punch In Time').waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
}

// Before / after at three sizes.
for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-attendance-settings-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-attendance-settings-after-${name}.png`);
  await page.context().close();
}

// Same saved body, old and new screen.
async function editAndSave(page, base, isBefore) {
  await open(page, base);
  await page.getByLabel('Mark Late After').fill('08:30');
  await page.getByLabel('Late Title (e.g. Late)').fill('Late arrival');
  if (isBefore) await page.getByRole('button', { name: 'Save', exact: true }).first().click();
  else await page.getByRole('button', { name: 'Save changes' }).click();
  await page.waitForTimeout(700);
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await editAndSave(pb, before.base, true);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await editAndSave(pa, after.base, false);
  check(sb.puts.length === 1 && sa.puts.length === 1, 'one save request from each screen');
  check(JSON.stringify(sb.puts[0]) === JSON.stringify(sa.puts[0]), 'the saved body is identical on the old and new screen');
  check(sa.puts[0].settings.customSchoolKey === 'keep-me', 'unknown keys are still preserved');
  await pb.context().close();
  await pa.context().close();
}

// Save bar behaviour, guard, failed save. This run is recorded.
{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const save = page.getByRole('button', { name: 'Save changes' });
  check((await page.getByRole('button', { name: /^Save/ }).count()) === 1, 'one Save button on the screen');
  check(await save.isDisabled(), 'Save is disabled until something changes');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('Main Campus'), 'context bar names the campus');
  await page.getByLabel('Mark Late After').hover();
  await page.getByLabel('Mark Late After').fill('08:30');
  await page.getByLabel('Late Title (e.g. Late)').fill('Late arrival');
  check((await page.locator('sf-settings-save-bar').innerText()).includes('2 unsaved changes'), 'save bar counts two unsaved changes');
  await shot(page, 's6-attendance-settings-unsaved-desktop.png');

  // Cancel restores the stored values.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await page.getByLabel('Late Title (e.g. Late)').inputValue()) === 'Late mark', 'Cancel restores the stored value');
  check(await save.isDisabled(), 'Save is disabled again after Cancel');

  // Leaving with edits asks first.
  await page.getByLabel('Late Title (e.g. Late)').fill('Late arrival');
  await page.locator('a[href="/admin/attendance"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-attendance-settings-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/attendance/settings'), 'staying keeps the screen and the edits');
  check((await page.getByLabel('Late Title (e.g. Late)').inputValue()) === 'Late arrival', 'edits survive "stay"');

  // Failed save keeps typed values and shows the server message.
  state.failSave = true;
  await save.click();
  await page.waitForTimeout(700);
  check((await page.locator('sf-settings-save-bar').innerText()).includes('must be before Half Day'), 'server message shows in the save bar');
  check((await page.getByLabel('Late Title (e.g. Late)').inputValue()) === 'Late arrival', 'typed value is kept after a failed save');
  await shot(page, 's6-attendance-settings-save-error-desktop.png');

  // Local validation blocks the request.
  state.failSave = false;
  const putsBefore = state.puts.length;
  await page.getByLabel('Mark Late After').fill('');
  await save.click();
  await page.waitForTimeout(400);
  check(state.puts.length === putsBefore, 'an invalid value is not sent');
  await page.getByLabel('Mark Late After').fill('08:30');
  await save.click();
  await page.waitForTimeout(700);
  check((await page.locator('sf-settings-save-bar').innerText()).includes('Saved'), 'save bar confirms the save');
  check(await save.isDisabled(), 'Save is disabled again after saving');
  await shot(page, 's6-attendance-settings-saved-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
