// Mocked-API screenshots and checks for Website CMS (S6; context bar, unsaved-document guard, load failure).
// SC_BEFORE_DIST=<build of main>  SC_VIDEO=<dir>  node scripts/settings-centre-s6-website-cms-screenshots.mjs
import { join } from 'node:path';
import { CURSOR_SCRIPT, check, exitWithResult, jsonReply, launch, outDir, seedSession, shellApis, sizes, startStaticServer, videoDir } from './lib/settings-mock-kit.mjs';

const BOOTSTRAP = {
  siteId: 's1', defaultSite: true, organizationId: 'demo-school', status: 'LIVE', displayName: 'Demo Public School', templateCode: 'classic',
  homepage: [{ type: 'HERO', enabled: true, order: 10, content: { title: 'Welcome', subtitle: 'To Demo School' } }],
  seo: { defaultTitle: 'Demo School', defaultDescription: 'A school', ogImageUrl: '' },
  theme: { primaryColor: '#0B3D91', secondaryColor: '#F5B700', tagline: 'CBSE, Nursery-XII', contactEmail: 'office@demo.school' },
  navigation: [], domains: [{ host: 'demo.school', primary: true, status: 'ACTIVE', sslStatus: 'ACTIVE' }], campuses: [],
};

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    const path = new URL(url).pathname;
    if (path === '/api/website/admin/bootstrap') {
      if (state.failBootstrap) return jsonReply(route, { success: false, message: 'Website service is unavailable', data: null }, 503);
      return jsonReply(route, BOOTSTRAP);
    }
    if (method === 'PUT' && path.startsWith('/api/website/admin/')) {
      const body = route.request().postDataJSON();
      state.writes.push({ path, body });
      if (state.failWrite) return jsonReply(route, { success: false, message: 'Colour is not valid', data: null }, 400);
      return jsonReply(route, body);
    }
    if (path === '/api/cms/admin/pages') return jsonReply(route, []);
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
async function open(page, base, tab = 'theme') {
  await page.goto(`${base}/admin/website-cms?tab=${tab}`, { waitUntil: 'domcontentloaded' });
  await page.locator(tab === 'theme' ? 'input[name=tagline]' : 'input[name=defaultTitle]').waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}

for (const [name, vp] of sizes) {
  if (before) {
    const page = await newPage(vp, newState());
    await open(page, before.base);
    await shot(page, `s6-website-cms-before-${name}.png`);
    await page.context().close();
  }
  const page = await newPage(vp, newState());
  await open(page, after.base);
  await shot(page, `s6-website-cms-after-${name}.png`);
  await page.context().close();
}

async function actions(page) {
  await page.locator('input[name=tagline]').fill('CBSE, Nursery-XII, Pune');
  await page.getByRole('button', { name: 'Save theme' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('tab', { name: /SEO/ }).first().click();
  await page.locator('input[name=defaultTitle]').fill('Demo School 2026');
  await page.getByRole('button', { name: 'Save SEO' }).click();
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
  check(sb.writes.length === 2 && sa.writes.length === 2, 'two writes (theme, SEO) from each screen');
  check(JSON.stringify(sb.writes) === JSON.stringify(sa.writes), 'the request bodies are identical on the old and new screen');
  await pb.context().close();
  await pa.context().close();
}

{
  const state = newState();
  const page = await newPage(sizes[0][1], state, true);
  await open(page, after.base);
  const dialog = page.getByRole('alertdialog');
  check((await page.locator('sf-settings-context-bar').innerText()).includes('whole school'), 'context bar says it applies to the whole school');
  check((await page.locator('.notice.unsaved').count()) === 0, 'no unsaved notice on a fresh load');

  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no prompt when nothing was edited');
  await page.goBack();
  await open(page, after.base);

  await page.locator('input[name=tagline]').hover();
  await page.locator('input[name=tagline]').fill('CBSE, Nursery-XII, Pune');
  await page.waitForTimeout(300);
  check((await page.locator('.notice.unsaved').innerText()).includes('Theme'), 'the unsaved notice names the edited document');
  await shot(page, 's6-website-cms-unsaved-desktop.png');
  await page.getByRole('tab', { name: /SEO/ }).first().click();
  await page.waitForTimeout(300);
  check((await page.locator('.notice.unsaved').count()) === 1, 'the notice stays visible on another tab');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await dialog.waitFor({ timeout: 5000 });
  await shot(page, 's6-website-cms-leave-confirm-desktop.png');
  await dialog.getByRole('button', { name: /stay|keep editing|cancel/i }).first().click();
  await page.waitForTimeout(300);
  check(page.url().includes('/admin/website-cms'), 'staying keeps the screen');
  await page.getByRole('tab', { name: /Theme/ }).first().click();
  await page.waitForTimeout(300);
  check((await page.locator('input[name=tagline]').inputValue()) === 'CBSE, Nursery-XII, Pune', 'the edit is still there');

  state.failWrite = true;
  await page.getByRole('button', { name: 'Save theme' }).click();
  await page.waitForTimeout(700);
  check((await page.locator('p.error').innerText()).includes('Colour is not valid'), 'server message is shown');
  check((await page.locator('.notice.unsaved').count()) === 1, 'still unsaved after a failed save');
  state.failWrite = false;
  await page.getByRole('button', { name: 'Save theme' }).click();
  await page.waitForTimeout(800);
  check((await page.locator('.notice.unsaved').count()) === 0, 'saving clears the unsaved notice');
  await page.locator('a[href="/admin/dashboard"]').first().click();
  await page.waitForTimeout(600);
  check(page.url().includes('/admin/dashboard'), 'no leave prompt once saved');
  await shot(page, 's6-website-cms-saved-desktop.png');

  const failState = { writes: [], failBootstrap: true };
  const p2 = await newPage(sizes[0][1], failState);
  await p2.goto(`${after.base}/admin/website-cms?tab=theme`, { waitUntil: 'domcontentloaded' });
  await p2.locator('p.error[role=alert]').waitFor({ timeout: 20000 });
  await p2.waitForTimeout(500);
  check((await p2.locator('p.error[role=alert]').innerText()).includes('Website service is unavailable'), 'a bootstrap failure is shown, not swallowed');
  check(await p2.getByRole('button', { name: 'Save theme' }).isDisabled(), 'Save theme is off while the site settings have not loaded');
  await shot(p2, 's6-website-cms-load-error-desktop.png');
  failState.failBootstrap = false;
  await p2.getByRole('button', { name: 'Try again' }).click();
  await p2.waitForTimeout(800);
  check((await p2.locator('input[name=tagline]').inputValue()) === 'CBSE, Nursery-XII' && (await p2.getByRole('button', { name: 'Save theme' }).isEnabled()), 'Try again loads the settings and re-enables Save');
  await p2.context().close();
  await page.waitForTimeout(400);
  await page.context().close();
}

await browser.close();
before?.server.close();
after.server.close();
exitWithResult();
