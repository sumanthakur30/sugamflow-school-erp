// Mocked-API screenshots and checks for the School setup screen (S6).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-school-setup-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const THEME = { organizationId: 'demo-school', version: 2, branding: { schoolName: 'Demo School', logoUrl: 'keep.png' }, colors: {}, typography: {} };
const ADMISSION = { moduleKey: 'admission', version: 4, settings: { admissionNoPrefix: 'ADM', admissionNoSeparator: '-', admissionNoYearDigits: 4, admissionNoIncludeBranch: true, admissionNoWidth: 4, customAdmissionKey: 'keep-me' } };

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/api/config/design-studio/theme')) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push({ url: 'theme', body });
        if (state.failTheme) return jsonReply(route, { success: false, message: 'Theme is locked', data: null }, 403);
        return jsonReply(route, body);
      }
      return jsonReply(route, THEME);
    }
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/modules/admission')) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push({ url: 'admission', body });
        if (state.failAdmission) return jsonReply(route, { success: false, message: 'Prefix not allowed', data: null }, 400);
        return jsonReply(route, body);
      }
      return jsonReply(route, ADMISSION);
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
  await page.goto(`${base}/admin/settings/setup`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('School name').waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-school-setup-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-school-setup-after-${name}.png`);
  await page.context().close();
}

async function edit(page) {
  await page.getByLabel('School name').fill('Demo Public School');
  await page.getByLabel('Prefix').fill('DPS');
  await page.getByLabel('Sequence width').fill('6');
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await edit(pb);
  await pb.getByRole('button', { name: 'Save school name' }).click();
  await pb.waitForTimeout(500);
  await pb.getByRole('button', { name: 'Save admission format' }).click();
  await pb.waitForTimeout(700);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await edit(pa);
  await pa.getByRole('button', { name: 'Save changes' }).click();
  await pa.waitForTimeout(1000);
  check(sb.puts.length === 2 && sa.puts.length === 2, 'two requests (theme, admission) from each screen');
  check(JSON.stringify(sb.puts) === JSON.stringify(sa.puts), 'the saved bodies are identical on the old and new screen, in the same order');
  check(sa.puts[0].body.branding.logoUrl === 'keep.png' && sa.puts[1].body.settings.customAdmissionKey === 'keep-me', 'unknown keys are preserved');
  await pb.context().close();
  await pa.context().close();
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
  await page.getByLabel('School name').hover();
  await edit(page);
  check((await bar.innerText()).includes('3 unsaved changes'), 'save bar counts three unsaved changes');
  await shot(page, 's6-school-setup-unsaved-desktop.png');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await page.getByLabel('Prefix').inputValue()) === 'ADM' && (await page.getByLabel('School name').inputValue()) === 'Demo School', 'Cancel restores both parts');
  check(await save.isDisabled(), 'Save is disabled again after Cancel');

  await edit(page);
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-school-setup-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/settings/setup') && (await page.getByLabel('Prefix').inputValue()) === 'DPS', 'staying keeps the screen and the edits');

  // Empty name is stopped before any request.
  await page.getByLabel('School name').fill('');
  await save.click();
  await page.waitForTimeout(300);
  check(state.puts.length === 0 && (await bar.innerText()).includes('Enter the school name'), 'an empty name is not sent');
  await page.getByLabel('School name').fill('Demo Public School');

  // The name saves, the admission format fails: the bar says both, and only the failed part stays unsaved.
  state.failAdmission = true;
  await save.click();
  await page.waitForTimeout(900);
  const text = await bar.innerText();
  check(text.includes('School name saved.') && text.includes('Prefix not allowed'), 'bar reports the saved name and the failed admission format');
  check((await page.getByLabel('Prefix').inputValue()) === 'DPS', 'typed prefix is kept after the failed save');
  check(!(await save.isDisabled()), 'Save stays enabled for the failed part');
  await shot(page, 's6-school-setup-partial-save-desktop.png');

  state.failAdmission = false;
  state.puts.length = 0;
  await save.click();
  await page.waitForTimeout(900);
  check(state.puts.length === 1 && state.puts[0].url === 'admission', 'the retry sends only the admission format');
  check((await bar.innerText()).includes('Admission format saved') && await save.isDisabled(), 'saved state disables Save');
  await shot(page, 's6-school-setup-saved-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
