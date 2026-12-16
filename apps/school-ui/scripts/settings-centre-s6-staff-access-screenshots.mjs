// Mocked-API screenshots and checks for Staff access (S6).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-staff-access-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const ACCOUNTS = [
  { id: 11, name: 'Asha Teacher', username: 'asha', role: 'TEACHER', status: 'ACTIVE' },
  { id: 12, name: 'Ravi Accountant', username: 'ravi', role: 'ACCOUNTANT', status: 'ACTIVE' },
];
const PERMS = { 11: ['MANAGE_CUSTOMERS'], 12: ['MANAGE_FINANCE'] };
const STAFF = { moduleKey: 'staff', version: 2, settings: { applyTeacherDefaultsOnInvite: true, defaultTeacherPermissions: ['MANAGE_CUSTOMERS', 'MANAGE_ORDERS'], customStaffKey: 'keep-me' } };
const raw = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/api/v1/accounts')) {
      if (url.includes('/role-templates')) return raw(route, []);
      const m = url.match(/accounts\/(\d+)\/permissions(\/sync-auth)?/);
      if (m) {
        const id = Number(m[1]);
        if (m[2]) return raw(route, {});
        if (method === 'PUT') {
          const body = route.request().postDataJSON();
          state.puts.push({ url: `account-${id}`, body });
          if (state.failPerms) return raw(route, { message: 'Cannot remove the last finance approver' }, 409);
          state.perms[id] = body.permissions;
          return raw(route, { userId: id, username: ACCOUNTS.find((a) => a.id === id).username, name: ACCOUNTS.find((a) => a.id === id).name, role: ACCOUNTS.find((a) => a.id === id).role, permissions: body.permissions });
        }
        const a = ACCOUNTS.find((x) => x.id === id);
        return raw(route, { userId: id, username: a.username, name: a.name, role: a.role, permissions: state.perms[id] });
      }
      return raw(route, ACCOUNTS);
    }
    if (shellApis(route, url)) return;
    if (url.includes('/api/config/modules/staff')) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.puts.push({ url: 'staff-module', body });
        if (state.failDefaults) return jsonReply(route, { success: false, message: 'Staff module is locked', data: null }, 403);
        state.staff = body;
        return jsonReply(route, body);
      }
      return jsonReply(route, state.staff);
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ puts: [], perms: structuredClone(PERMS), staff: structuredClone(STAFF) });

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
const teacherGrid = (page) => page.locator('.roles-panel .perm-grid');
const accountGrid = (page) => page.locator('.permission-editor .perm-grid');
async function open(page, base) {
  await page.goto(`${base}/admin/staff-access`, { waitUntil: 'domcontentloaded' });
  await page.locator('button.account-item').first().waitFor({ timeout: 20000 });
  await page.locator('button.account-item', { hasText: 'Ravi' }).click();
  await accountGrid(page).waitFor({ timeout: 8000 });
  await page.waitForTimeout(500);
}
const on = async (grid, label) => (await grid.locator('button.perm-toggle', { hasText: label }).first().getAttribute('aria-pressed')) === 'true';

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-staff-access-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-staff-access-after-${name}.png`);
  await page.context().close();
}

async function edit(page) {
  const t = teacherGrid(page).locator('button.perm-toggle', { hasText: 'Finance' }).first();
  if ((await t.getAttribute('aria-pressed')) !== 'true') await t.click();
  const a = accountGrid(page).locator('button.perm-toggle', { hasText: 'Manage admissions' }).first();
  if ((await a.getAttribute('aria-pressed')) !== 'true') await a.click();
}
if (before) {
  const sb = newState();
  const pb = await newPage(sizes[0][1], sb);
  await open(pb, before.base);
  await edit(pb);
  await pb.getByRole('button', { name: 'Save teacher defaults' }).click();
  await pb.waitForTimeout(600);
  await pb.getByRole('button', { name: 'Save permissions' }).click();
  await pb.waitForTimeout(800);
  const sa = newState();
  const pa = await newPage(sizes[0][1], sa);
  await open(pa, after.base);
  await edit(pa);
  await pa.getByRole('button', { name: 'Save changes' }).click();
  await pa.waitForTimeout(1200);
  check(sb.puts.length === 2 && sa.puts.length === 2, 'two requests (teacher defaults, account permissions) from each screen');
  check(JSON.stringify(sb.puts) === JSON.stringify(sa.puts), 'the saved bodies are identical on the old and new screen, in the same order');
  check(sa.puts[0].body.settings.customStaffKey === 'keep-me', 'unknown staff settings are preserved');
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
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  await accountGrid(page).locator('button.perm-toggle', { hasText: 'Manage admissions' }).first().hover();
  await edit(page);
  await page.waitForTimeout(300);
  check((await bar.innerText()).includes('2 unsaved changes'), 'save bar counts one teacher-default and one permission change');
  await shot(page, 's6-staff-access-unsaved-desktop.png');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check(!(await on(teacherGrid(page), 'Finance')) && !(await on(accountGrid(page), 'Manage admissions')), 'Cancel restores both parts');

  // Opening another login with edits asks first.
  await edit(page);
  await page.locator('button.account-item', { hasText: 'Asha' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-staff-access-switch-login-confirm-desktop.png');
  await dialog.getByRole('button', { name: /keep editing/i }).click();
  await page.waitForTimeout(300);
  check((await page.locator('.permission-editor h3').innerText()).includes('Ravi'), 'keep editing stays on the same login');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await dialog.waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: /keep editing|stay|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/staff-access'), 'leaving with edits asks first');

  // Teacher defaults fail, permissions succeed: bar says both, defaults stay unsaved.
  state.failDefaults = true;
  await save.click();
  await page.waitForTimeout(1000);
  const text = await bar.innerText();
  check(text.includes('Staff module is locked') && text.includes('Saved permissions for Ravi'), 'bar reports the failed defaults and the saved permissions');
  check(await on(teacherGrid(page), 'Finance'), 'the teacher default switch stays as typed after the failed save');
  await shot(page, 's6-staff-access-partial-save-desktop.png');
  state.failDefaults = false;
  state.puts.length = 0;
  await save.click();
  await page.waitForTimeout(900);
  check(state.puts.length === 1 && state.puts[0].url === 'staff-module', 'the retry sends only the teacher defaults');
  check(await save.isDisabled(), 'saved state disables Save');
  await shot(page, 's6-staff-access-saved-desktop.png');

  // Failed permission save keeps the draft.
  state.failPerms = true;
  await accountGrid(page).locator('button.perm-toggle', { hasText: 'Finance' }).first().click();
  await save.click();
  await page.waitForTimeout(800);
  check((await bar.innerText()).includes('Cannot remove the last finance approver'), 'a failed permission save shows the server message');
  await shot(page, 's6-staff-access-save-error-desktop.png');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
