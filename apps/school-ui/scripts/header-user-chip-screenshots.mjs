// Mocked-auth check that the admin header user menu stays reachable at every width.
// Usage: npm run build && node scripts/header-user-chip-screenshots.mjs [before|after]
// Env: HDR_MEDIA (output dir), PLAYWRIGHT_CHROME.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distRoot = join(__dirname, '../dist/school-ui/browser');
const phase = process.argv[2] || 'after';
const outDir = process.env.HDR_MEDIA || join(__dirname, '../dist/header-shots');
mkdirSync(outDir, { recursive: true });

const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

function startStaticServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = join(distRoot, urlPath === '/' ? 'index.html' : urlPath);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = join(distRoot, 'index.html');
      res.writeHead(200, { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

function fakeJwt() {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ sub: 'owner', shopId: 'demo-school', tenantId: 1, role: 'SHOP_OWNER', permissions: ['MANAGE_INSTITUTION_SETTINGS'], exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url');
  return `${header}.${payload}.x`;
}

const flags = Object.fromEntries(
  ['ATTENDANCE', 'STUDENT_MASTER', 'FEE', 'EXAM', 'OFFLINE_MODE', 'ADMISSION', 'STAFF_MASTER', 'REPORT_BUILDER', 'FORM_BUILDER', 'WORKFLOW_BUILDER', 'RULE_ENGINE', 'ADMIN_CONFIG', 'AUDIT_LOGS', 'WHITE_LABEL', 'PARENT_APP', 'TEACHER_APP', 'WEBSITE_CMS', 'MULTI_BRANCH', 'CBSE_COMPLIANCE', 'AI'].map((k) => [`FEATURE_${k}`, true]),
);

async function seedSession(page) {
  const token = fakeJwt();
  await page.addInitScript(({ token }) => {
    localStorage.setItem('sf.accessToken', token);
    localStorage.setItem('sf.session', JSON.stringify({ shopId: 'demo-school', tenantId: 1, username: 'owner', role: 'SHOP_OWNER', accessToken: token }));
    localStorage.setItem('sf.tenantId', 'demo-school');
    localStorage.setItem('sf.branchId', 'main');
    localStorage.setItem('sf.sessionId', '2025-26');
    localStorage.setItem('sf.userId', 'owner');
    localStorage.setItem('sf.role', 'SHOP_OWNER');
  }, { token });
}

async function mockApis(page) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, message: null }) });
    if (url.match(/\/api\/config\/modules\/([a-z_]+)(?:\?|$)/)) return json({ moduleKey: 'x', disableMode: 'HIDE_NAV_READ_HISTORY', settings: { enabled: true } });
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags, limits: {} });
    if (url.includes('/api/config/ui/nav-prefs')) return json({ favorites: [], recent: [] });
    if (url.includes('/api/config/ui/academic-sessions')) return json([{ key: '2025-26', label: '2025-26', current: true }]);
    if (url.includes('/api/config/design-studio/theme')) return json({ organizationId: 'demo-school', branding: { schoolName: 'Demo School' }, colors: {}, typography: {} });
    if (url.includes('/api/config/branches/bootstrap')) return json({ featureEnabled: true, currentBranchKey: 'main', branches: [{ branchKey: 'main', name: 'Main Campus', organizationId: 'demo-school' }] });
    if (url.includes('/api/config/menus')) return json([]);
    if (url.includes('/api/config/')) return json({});
    if (url.includes('/api/')) return json([]);
    return route.continue();
  });
}

const widths = [
  ['1024', 1024, 768],
  ['1280', 1280, 800],
  ['1366', 1366, 768],
  ['1440', 1440, 900],
  ['1920', 1920, 1080],
  ['mobile-390', 390, 844],
];

const failures = [];
const check = (ok, message) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
};

if (!existsSync(join(distRoot, 'index.html'))) {
  console.error('Missing build at', distRoot);
  process.exit(1);
}
const { server, base } = await startStaticServer();
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME || '/usr/local/bin/google-chrome' });

try {
  for (const [label, width, height] of widths) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await seedSession(page);
    await mockApis(page);
    await page.goto(`${base}/admin/student-directory`, { waitUntil: 'domcontentloaded' });
    await page.locator('.context-bar .search-trigger').waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(outDir, `header-${phase}-${label}.png`), clip: { x: 0, y: 0, width, height: 70 } });

    const chip = page.locator('.context-bar .user-chip');
    const visible = await chip.isVisible();
    check(visible, `${label}: user chip visible`);
    if (visible) {
      const box = await chip.boundingBox();
      check(box.x >= 0 && box.x + box.width <= width + 0.5, `${label}: user chip inside viewport (${Math.round(box.x)}..${Math.round(box.x + box.width)})`);
      await chip.click();
      const menu = page.locator('.workspace-menu');
      await menu.waitFor({ timeout: 3000 });
      const mb = await menu.boundingBox();
      check(mb.x >= 0 && mb.x + mb.width <= width + 0.5, `${label}: dropdown inside viewport`);
      for (const t of ['Admin desk', 'Parent app', 'Student app', 'Teacher app', 'Customise menu', 'Sign out']) {
        check(await menu.getByText(t, { exact: true }).isVisible(), `${label}: dropdown shows ${t}`);
      }
      await page.screenshot({ path: join(outDir, `header-${phase}-${label}-menu.png`), clip: { x: 0, y: 0, width, height: Math.min(height, 400) } });
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, `${label}: no horizontal page overflow (${overflow})`);
    const row = await page.evaluate(() => {
      const r = document.querySelector('.context-row');
      return r.scrollWidth - r.clientWidth;
    });
    check(row <= 0, `${label}: header row not clipped (${row})`);
    for (const sel of ['.context-menu-toggle', '.search-trigger', '.context-actions .quick .icon-btn', '.context-actions .approval-bell']) {
      const el = page.locator(`.context-bar ${sel}`).first();
      if (await el.count()) {
        const b = await el.boundingBox();
        check(!!b && b.x + b.width <= width + 0.5, `${label}: ${sel} inside viewport`);
      }
    }
    if (width > 900) {
      check(await page.locator('.context-bar .context-pill').count() >= 3, `${label}: campus/session/status pills present`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failures.length ? `${failures.length} failure(s)` : 'ALL PASS');
process.exit(phase === 'before' ? 0 : failures.length ? 1 : 0);
