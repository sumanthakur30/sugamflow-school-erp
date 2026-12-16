// Mocked-API run of the Settings Centre landing, an area page and global search.
// Usage: npm run build && node scripts/settings-centre-s1-screenshots.mjs
// Env: SC_MEDIA (output dir), SC_VIDEO (video dir, optional), PLAYWRIGHT_CHROME.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distRoot = join(__dirname, '../dist/school-ui/browser');
const outDir = process.env.SC_MEDIA || '/cursor/stores/self/media/settings-centre';
const videoDir = process.env.SC_VIDEO || '';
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

const categorySource = readFileSync(join(__dirname, '../src/app/features/settings-centre/settings-categories.ts'), 'utf8');
const categoryKeys = [...categorySource.matchAll(/^\s+def\('([a-z_]+)'/gm)].map((m) => m[1]);

const lateFeeField = { moduleKey: 'fee', key: 'lateFeePerDay', label: 'Late fee per day', type: 'NUMBER', group: 'Late fees', description: 'Amount added for every day a fee is overdue.', defaultValue: 0, min: 0 };
const categories = categoryKeys.map((key) => ({
  key,
  title: key,
  description: '',
  scope: 'MODULE',
  status: key === 'fee' ? 'ATTENTION' : key === 'institution' ? 'CONFIGURED' : 'DEFAULT',
  issues: key === 'fee' ? ['Late fee is not set'] : [],
  modules: key === 'fee' ? [{ moduleKey: 'fee', fields: [lateFeeField] }] : [],
}));

const flags = Object.fromEntries(
  ['ATTENDANCE', 'STUDENT_MASTER', 'FEE', 'EXAM', 'OFFLINE_MODE', 'ADMISSION', 'STAFF_MASTER', 'REPORT_BUILDER', 'FORM_BUILDER', 'WORKFLOW_BUILDER', 'RULE_ENGINE', 'ADMIN_CONFIG', 'AUDIT_LOGS', 'WHITE_LABEL', 'WEBSITE_CMS', 'MULTI_BRANCH', 'CBSE_COMPLIANCE', 'AI'].map((k) => [`FEATURE_${k}`, true]),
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
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags, limits: {} });
    if (url.includes('/api/config/settings/categories')) return json({ canEdit: true, categories });
    if (url.includes('/api/config/ui/nav-prefs')) return json({ favorites: [], recent: ['/admin/audit', '/admin/reports', '/admin/attendance/settings'] });
    if (url.includes('/api/config/ui/academic-sessions')) return json([{ key: '2025-26', label: '2025-26', current: true }]);
    if (url.includes('/api/config/design-studio/theme')) return json({ organizationId: 'demo-school', branding: { schoolName: 'Demo School' }, colors: {}, typography: {} });
    if (url.includes('/api/config/branches/bootstrap')) return json({ featureEnabled: true, currentBranchKey: 'main', branches: [{ branchKey: 'main', name: 'Main Campus', organizationId: 'demo-school' }] });
    if (url.includes('/api/config/menus')) return json([]);
    if (url.includes('/api/config/modules/')) return json({ moduleKey: 'fee', settings: {} });
    if (url.includes('/api/config/')) return json({});
    if (url.includes('/api/')) return json([]);
    return route.continue();
  });
}

const CURSOR_SCRIPT = `
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;z-index:2147483647;width:16px;height:16px;border-radius:50%;background:rgba(220,38,38,.75);border:2px solid #fff;pointer-events:none;left:-20px;top:-20px;transform:translate(-50%,-50%)';
    document.body.appendChild(dot);
    document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
  });
`;

async function moveTo(page, locator) {
  const box = await locator.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
}

async function openLanding(page, base) {
  await page.goto(`${base}/admin/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Settings Centre', level: 1 }).waitFor({ timeout: 20000 });
  await page.getByText('Organisation & General').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

const sizes = [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 820, height: 1180 }],
  ['mobile', { width: 390, height: 844 }],
];

if (!existsSync(join(distRoot, 'index.html'))) {
  console.error('Missing build at', distRoot);
  process.exit(1);
}
const { server, base } = await startStaticServer();
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME || '/usr/local/bin/google-chrome' });
const shot = async (page, name) => {
  await page.screenshot({ path: join(outDir, name) });
  console.log('wrote', join(outDir, name));
};

try {
  for (const [label, viewport] of sizes) {
    const page = await browser.newPage({ viewport });
    await seedSession(page);
    await mockApis(page);
    await openLanding(page, base);
    await shot(page, `s1-landing-${label}.png`);

    await page.goto(`${base}/admin/settings/areas/organisation`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Organisation & General', level: 1 }).waitFor({ timeout: 20000 });
    await page.getByText('School profile').first().waitFor();
    await page.waitForTimeout(400);
    await shot(page, `s1-area-${label}.png`);

    await openLanding(page, base);
    const input = page.getByRole('combobox', { name: 'Search settings' });
    await input.click();
    await input.fill('late fee');
    await page.getByRole('listbox').getByRole('option').first().waitFor();
    await page.waitForTimeout(300);
    await shot(page, `s1-search-${label}.png`);
    await page.close();
  }

  const legacy = await browser.newPage({ viewport: sizes[0][1] });
  await seedSession(legacy);
  await mockApis(legacy);
  await legacy.goto(`${base}/admin/settings?legacy=1`, { waitUntil: 'domcontentloaded' });
  await legacy.getByText('You are viewing the classic settings page.').waitFor({ timeout: 20000 });
  await legacy.waitForTimeout(500);
  await shot(legacy, 's1-legacy-desktop.png');
  await legacy.close();

  if (videoDir) {
    mkdirSync(videoDir, { recursive: true });
    const viewport = { width: 1280, height: 800 };
    const ctx = await browser.newContext({ viewport, recordVideo: { dir: videoDir, size: viewport } });
    const page = await ctx.newPage();
    await page.addInitScript(CURSOR_SCRIPT);
    await seedSession(page);
    await mockApis(page);
    await openLanding(page, base);
    await page.waitForTimeout(1200);
    const card = page.getByRole('link', { name: /Organisation & General/ });
    await moveTo(page, card);
    await page.waitForTimeout(600);
    await card.click();
    await page.getByRole('heading', { name: 'Organisation & General', level: 1 }).waitFor();
    await page.waitForTimeout(1500);
    await page.getByRole('link', { name: 'All settings' }).click();
    await page.getByText('Recently visited').waitFor();
    const input = page.getByRole('combobox', { name: 'Search settings' });
    await moveTo(page, input);
    await input.click();
    await input.pressSequentially('late fee', { delay: 120 });
    await page.getByRole('listbox').getByRole('option').first().waitFor();
    await page.waitForTimeout(1200);
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/admin\/settings\/fee/);
    await page.waitForTimeout(2000);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
