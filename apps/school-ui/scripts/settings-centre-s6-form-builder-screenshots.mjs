// Mocked-API screenshots and checks for Form Builder (S6; shell chrome and unsaved guard only).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-form-builder-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const section = { id: 'main', title: 'Main', repeatable: false, fields: [{ key: 'name', label: 'Student name', type: 'TEXTBOX', mandatory: true, showInReports: true, showOnIdCard: false }] };
const FORMS = [
  { formKey: 'admission_form', title: 'Admission form', sections: [section] },
  { formKey: 'staff_form', title: 'Staff form', sections: [section] },
];
const VERSIONS = {
  admission_form: [
    { formKey: 'admission_form', version: 2, status: 'DRAFT', layoutMode: 'SINGLE', changeNote: 'Add Aadhaar', payload: { title: 'Admission form', sections: [section] } },
    { formKey: 'admission_form', version: 1, status: 'PUBLISHED', live: true, layoutMode: 'SINGLE', changeNote: 'First', payload: { title: 'Admission form', sections: [section] } },
  ],
  staff_form: [],
};

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const path = new URL(url).pathname;
    if (path === '/api/forms/field-types') return jsonReply(route, ['TEXTBOX', 'DROPDOWN', 'DATE']);
    if (path === '/api/forms') {
      if (state.failLoad) return jsonReply(route, { success: false, message: 'Forms service is unavailable', data: null }, 503);
      return jsonReply(route, FORMS);
    }
    let m = path.match(/^\/api\/forms\/([^/]+)\/versions\/(\d+)$/);
    if (m) {
      const row = VERSIONS[m[1]].find((v) => v.version === Number(m[2]));
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.writes.push({ method, path, body });
        if (state.failWrite) return jsonReply(route, { success: false, message: 'Duplicate field key', data: null }, 400);
        return jsonReply(route, { ...row, payload: body.payload ?? row.payload, changeNote: body.changeNote ?? row.changeNote });
      }
      return jsonReply(route, row);
    }
    m = path.match(/^\/api\/forms\/([^/]+)\/versions$/);
    if (m) return jsonReply(route, VERSIONS[m[1]] ?? []);
    m = path.match(/^\/api\/forms\/([^/]+)$/);
    if (m) return jsonReply(route, FORMS.find((f) => f.formKey === m[1]) ?? {});
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ writes: [] });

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
  await page.goto(`${base}/admin/forms`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name=title]').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-form-builder-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-form-builder-after-${name}.png`);
  await page.context().close();
}

async function editAndSave(page) {
  await page.locator('input[name=title]').fill('Admission form 2026');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForTimeout(800);
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await editAndSave(pb);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await editAndSave(pa);
  check(sb.writes.length === 1 && sa.writes.length === 1, 'one draft save request from each screen');
  check(JSON.stringify(sb.writes) === JSON.stringify(sa.writes), 'the saved body is identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const dialog = page.getByRole('alertdialog');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');

  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no prompt when nothing was edited');
  await page.goBack();
  await open(page, after.base);

  await page.locator('input[name=title]').hover();
  await page.locator('input[name=title]').fill('Admission form 2026');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-form-builder-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/forms') && (await page.locator('input[name=title]').inputValue()) === 'Admission form 2026', 'staying keeps the edits');

  await page.locator('.editor-row', { hasText: 'Staff form' }).first().click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-form-builder-switch-confirm-desktop.png');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await page.waitForTimeout(300);
  check((await page.locator('input[name=title]').inputValue()) === 'Admission form 2026', 'declining the switch keeps the edits');
  await page.locator('.editor-row', { hasText: 'Staff form' }).first().click();
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await page.waitForTimeout(800);
  check((await page.locator('input[name=title]').inputValue()) === 'Staff form', 'discarding opens the other form');

  await page.locator('input[name=title]').fill('Staff form 2');
  await page.getByRole('button', { name: /Save as draft/ }).waitFor({ timeout: 5000 });
  await page.locator('.editor-row', { hasText: 'Admission form' }).first().click();
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await page.waitForTimeout(800);
  await page.locator('input[name=title]').fill('Admission form 3');
  state.failWrite = true;
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForTimeout(700);
  check((await page.locator('p.error').innerText()).includes('Duplicate field key'), 'server message is shown');
  check((await page.locator('input[name=title]').inputValue()) === 'Admission form 3', 'typed value is kept after a failed save');
  state.failWrite = false;
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.waitForTimeout(900);
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no leave prompt once the draft is saved');
  await shot(page, 's6-form-builder-saved-desktop.png');

  const p2 = await newPage(sizes[0][1], { writes: [], failLoad: true });
  await p2.goto(`${after.base}/admin/forms`, { waitUntil: 'domcontentloaded' });
  await p2.locator('sf-settings-error-state').waitFor({ timeout: 20000 });
  check((await p2.locator('sf-settings-error-state').innerText()).includes('Forms service is unavailable'), 'a load failure shows the error state');
  await shot(p2, 's6-form-builder-load-error-desktop.png');
  await p2.context().close();
  await page.waitForTimeout(400);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
