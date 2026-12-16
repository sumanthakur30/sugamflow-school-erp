// Mocked-API screenshots and checks for Certificate types (S6; catalogue screen, no single save bar).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-certificate-types-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const TYPES = [
  { id: '1', typeKey: 'bonafide', title: 'Bonafide Certificate', category: 'Academic', status: 'PUBLISHED', templateKey: 'bonafide', theme: 'classic', themesSupported: true, createdAt: '2026-01-10T09:00:00Z' },
  { id: '2', typeKey: 'transfer', title: 'Transfer Certificate', category: 'Exit', status: 'PUBLISHED', templateKey: 'transfer', theme: 'formal', themesSupported: true, createdAt: '2026-01-11T09:00:00Z' },
  { id: '3', typeKey: 'idcard', title: 'ID Card', category: 'Identity', status: 'DRAFT', templateKey: 'idcard', themesSupported: false, createdAt: '2026-01-12T09:00:00Z' },
];

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (shellApis(route, url)) return;
    if (url.includes('/api/reports/certificate-types')) {
      if (method === 'GET') {
        if (state.failLoad) return jsonReply(route, { success: false, message: 'Reports service is unavailable', data: null }, 503);
        const q = (new URL(url).searchParams.get('q') || '').toLowerCase();
        const items = state.types.filter((t) => !q || t.title.toLowerCase().includes(q));
        return jsonReply(route, { items, page: 0, size: 10, totalElements: items.length });
      }
      const body = route.request().postDataJSON();
      state.writes.push({ method, url: url.split('/api/reports/')[1], body });
      if (state.failWrite) return jsonReply(route, { success: false, message: 'Key already exists', data: null }, 409);
      if (method === 'POST' && url.endsWith('/archive')) {
        const key = url.split('/certificate-types/')[1].split('/')[0];
        state.types = state.types.map((t) => (t.typeKey === key ? { ...t, status: 'ARCHIVED' } : t));
        return jsonReply(route, {});
      }
      if (method === 'POST') {
        const row = { id: 'n', ...body, templateKey: body.templateKey || body.typeKey, themesSupported: true };
        state.types = [row, ...state.types];
        return jsonReply(route, row);
      }
      return jsonReply(route, body);
    }
    if (url.includes('/api/config/')) return jsonReply(route, {});
    return jsonReply(route, []);
  });
}

const beforeDist = process.env.SC_BEFORE_DIST || '';
const after = await startStaticServer();
const before = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await launch();
const newState = () => ({ writes: [], types: structuredClone(TYPES) });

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
  await page.goto(`${base}/admin/certificate-types`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Bonafide Certificate').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-certificate-types-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-certificate-types-after-${name}.png`);
  await page.context().close();
}

async function actions(page, isNew) {
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: isNew ? 'Add certificate type' : '+', exact: true }).click();
  await page.getByPlaceholder('Bonafide Certificate').fill('Character Certificate');
  await page.getByPlaceholder('bonafide', { exact: true }).fill('character');
  await page.locator('.add-panel').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(700);
  await page.locator('#theme-bonafide').selectOption('formal');
  await page.waitForTimeout(700);
  await page.locator('tr', { hasText: 'Transfer Certificate' }).getByRole('button', { name: 'Archive' }).click();
  if (isNew) {
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive', exact: true }).click();
  }
  await page.waitForTimeout(700);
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
  check(sb.writes.length === 3 && sa.writes.length === 3, 'three writes (create, theme, archive) from each screen');
  check(JSON.stringify(sb.writes) === JSON.stringify(sa.writes), 'the request bodies are identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  const add = page.getByRole('button', { name: 'Add certificate type', exact: true });
  await add.hover();
  await add.click();
  await page.getByPlaceholder('Bonafide Certificate').fill('Character Certificate');
  await page.waitForTimeout(300);
  await shot(page, 's6-certificate-types-add-desktop.png');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  const dialog = page.getByRole('alertdialog');
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-certificate-types-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/certificate-types') && (await page.getByPlaceholder('Bonafide Certificate').inputValue()) === 'Character Certificate', 'staying keeps the half-filled form');

  await page.locator('.add-panel').getByRole('button', { name: 'Cancel', exact: true }).click();
  await dialog.waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await page.waitForTimeout(300);
  check(await page.locator('.add-panel').isVisible(), 'Cancel asks before throwing away a half-filled form');
  state.failWrite = true;
  await page.getByPlaceholder('bonafide', { exact: true }).fill('bonafide');
  await page.locator('.add-panel').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(700);
  check((await page.locator('p.error').innerText()).includes('Key already exists'), 'server message is shown');
  check((await page.getByPlaceholder('Bonafide Certificate').inputValue()) === 'Character Certificate', 'typed values are kept after a failed save');
  await shot(page, 's6-certificate-types-save-error-desktop.png');
  state.failWrite = false;
  await page.getByPlaceholder('bonafide', { exact: true }).fill('character');
  await page.locator('.add-panel').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(900);
  check(!(await page.locator('.add-panel').isVisible()) && (await page.getByText('Character Certificate').count()) > 0, 'saved type appears in the list and the form closes');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no leave prompt once the form is saved');
  await page.goBack();
  await page.getByText('Bonafide Certificate').first().waitFor({ timeout: 10000 });

  await page.locator('tr', { hasText: 'Transfer Certificate' }).getByRole('button', { name: 'Archive' }).click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-certificate-types-archive-confirm-desktop.png');
  await dialog.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForTimeout(400);
  check(!state.writes.some((w) => w.url.endsWith('/archive')), 'declining the archive confirm sends nothing');

  await page.getByPlaceholder(/Search/).fill('zzz');
  await page.waitForTimeout(900);
  check((await page.locator('sf-settings-empty-state').count()) === 1, 'no matches shows the empty state');
  await shot(page, 's6-certificate-types-empty-desktop.png');
  state.failLoad = true;
  await page.getByPlaceholder(/Search/).fill('');
  await page.getByPlaceholder(/Search/).fill('b');
  await page.waitForTimeout(900);
  check((await page.locator('sf-settings-error-state').innerText()).includes('Reports service is unavailable'), 'a load failure shows the error state');
  await shot(page, 's6-certificate-types-load-error-desktop.png');
  state.failLoad = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.waitForTimeout(900);
  check((await page.getByText('Bonafide Certificate').count()) > 0, 'Try again reloads the list');
  await page.waitForTimeout(500);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
