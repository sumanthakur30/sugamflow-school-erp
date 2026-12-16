// Mocked-API screenshots and checks for the Document designer (S6; chrome, unsaved flag and guards only).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-report-designer-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const el = (id, type, text, x, y, width, height) => ({ id, type, text, x, y, width, height, fontSize: 14 });
const TEMPLATES = {
  report_card: { templateKey: 'report_card', name: 'Report card', layout: { width: 794, height: 1123, units: 'px', paper: 'A4' }, elements: [el('e1', 'heading', 'Report Card', 40, 30, 400, 40), el('e2', 'text', 'Student name', 40, 100, 300, 24)] },
  admit_card: { templateKey: 'admit_card', name: 'Admit card', layout: { width: 794, height: 560, units: 'px', paper: 'A4' }, elements: [el('a1', 'heading', 'Admit Card', 40, 30, 400, 40)] },
};

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const path = new URL(url).pathname;
    if (path === '/api/reports/bootstrap') {
      if (state.failBootstrap) return jsonReply(route, { success: false, message: 'Reports service is unavailable', data: null }, 503);
      return jsonReply(route, {
        featureEnabled: true, elementTypes: [{ type: 'text', label: 'Text' }, { type: 'heading', label: 'Heading' }], fieldTokens: [], samplePreviewData: {}, exportFormats: ['PDF'],
        templates: Object.values(TEMPLATES).map((t) => ({ templateKey: t.templateKey, name: t.name })),
      });
    }
    const m = path.match(/^\/api\/reports\/templates\/([^/]+)$/);
    if (m) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON();
        state.writes.push({ key: m[1], body });
        if (state.failWrite) return jsonReply(route, { success: false, message: 'Template is too large', data: null }, 400);
        return jsonReply(route, body);
      }
      return jsonReply(route, TEMPLATES[m[1]]);
    }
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
  await page.goto(`${base}/admin/reports`, { waitUntil: 'domcontentloaded' });
  await page.locator('.canvas .el').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}
async function edit(page) {
  await page.locator('.canvas .el', { hasText: 'Student name' }).first().click();
  await page.locator('textarea[name=text]').fill('Pupil name');
  await page.waitForTimeout(300);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-report-designer-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-report-designer-after-${name}.png`);
  await page.context().close();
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
  await pa.getByRole('button', { name: 'Save', exact: true }).click();
  await pa.waitForTimeout(700);
  check(sb.writes.length === 1 && sa.writes.length === 1, 'one save request from each screen');
  check(JSON.stringify(sb.writes) === JSON.stringify(sa.writes), 'the saved template body is identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const dialog = page.getByRole('alertdialog');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  check((await page.locator('.unsaved-flag').count()) === 0, 'no unsaved flag on a fresh load');

  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no prompt when nothing was edited');
  await page.goBack();
  await open(page, after.base);

  await page.locator('.canvas .el', { hasText: 'Student name' }).first().hover();
  await edit(page);
  check((await page.locator('.unsaved-flag').count()) === 1, 'editing a block shows the unsaved flag');
  await shot(page, 's6-report-designer-unsaved-desktop.png');
  await page.locator('.template-btn', { hasText: 'Admit card' }).click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-report-designer-switch-confirm-desktop.png');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await page.waitForTimeout(300);
  check((await page.locator('textarea[name=text]').inputValue()) === 'Pupil name', 'declining the switch keeps the edit');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-report-designer-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/reports'), 'staying keeps the designer open');

  state.failWrite = true;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(700);
  check((await page.locator('p.error').innerText()).includes('Template is too large'), 'server message is shown');
  check((await page.locator('.unsaved-flag').count()) === 1, 'still unsaved after a failed save');
  state.failWrite = false;
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(800);
  check((await page.locator('.unsaved-flag').count()) === 0, 'saving clears the flag');
  await page.locator('.template-btn', { hasText: 'Admit card' }).click();
  await page.waitForTimeout(800);
  check((await page.locator('.canvas .el').first().innerText()).includes('Admit Card'), 'switching is free once saved');
  await shot(page, 's6-report-designer-saved-desktop.png');

  const p2 = await newPage(sizes[0][1], { writes: [], failBootstrap: true });
  await p2.goto(`${after.base}/admin/reports`, { waitUntil: 'domcontentloaded' });
  await p2.locator('p.error[role=alert]').waitFor({ timeout: 20000 });
  check((await p2.locator('p.error[role=alert]').innerText()).trim().length > 20, 'a load failure shows a message');
  check((await p2.getByRole('button', { name: 'Try again' }).count()) === 1, 'a load failure offers Try again');
  await shot(p2, 's6-report-designer-load-error-desktop.png');
  await p2.context().close();
  await page.waitForTimeout(400);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
