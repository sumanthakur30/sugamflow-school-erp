// Mocked-API run of Settings Centre S8 (sidebar lists one Configuration/Settings entry for screens the Centre covers).
// before = switch off (default), after = switch on (localStorage sf.settingsNav=1).
// Usage: npm run build && node scripts/settings-centre-s8-sidebar-screenshots.mjs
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

const catalog = JSON.parse(readFileSync(join(__dirname, '../src/app/features/settings-centre/testdata/settings-field-catalog.json'), 'utf8'));
const CATEGORY_MODULES = { fee: ['fee'], attendance: ['attendance'], student: ['student', 'masters'], communication: ['communication'] };
const TITLES = { fee: 'Fees', attendance: 'Attendance', student: 'Students', communication: 'Communication' };

const STORED = {};
for (const [moduleKey, fields] of Object.entries(catalog)) {
  STORED[moduleKey] = Object.fromEntries(fields.map((f) => [f.key, f.defaultValue]));
}
Object.assign(STORED.fee, { lateFeeEnabled: true, defaultGstRate: 18, dueReminderChannels: ['EMAIL'] });
Object.assign(STORED.attendance, { punchInTime: '08:30', markLateAfter: '09:15', rosterNotificationChannels: ['SMS', 'IN_APP'] });
Object.assign(STORED.masters, { houses: ['Red', 'Blue', 'Legacy house'] });

const categories = Object.entries(CATEGORY_MODULES).map(([key, modules]) => ({
  key,
  title: TITLES[key],
  description: '',
  scope: 'BRANCH',
  status: 'CONFIGURED',
  issues: [],
  modules: modules.map((moduleKey) => ({ moduleKey, fields: catalog[moduleKey] })),
}));

const flags = Object.fromEntries(
  ['ATTENDANCE', 'STUDENT_MASTER', 'FEE', 'EXAM', 'OFFLINE_MODE', 'ADMISSION', 'STAFF_MASTER', 'REPORT_BUILDER', 'FORM_BUILDER', 'WORKFLOW_BUILDER', 'RULE_ENGINE', 'ADMIN_CONFIG', 'AUDIT_LOGS', 'WHITE_LABEL', 'WEBSITE_CMS', 'MULTI_BRANCH', 'CBSE_COMPLIANCE', 'AI'].map((k) => [`FEATURE_${k}`, true]),
);

async function seedSession(page, branch = 'main', navSwitch = null) {
  const token = fakeJwt();
  await page.addInitScript(({ token, branch, navSwitch }) => {
    if (navSwitch !== null) localStorage.setItem('sf.settingsNav', navSwitch);
    localStorage.setItem('sf.accessToken', token);
    localStorage.setItem('sf.session', JSON.stringify({ shopId: 'demo-school', tenantId: 1, username: 'owner', role: 'SHOP_OWNER', accessToken: token }));
    localStorage.setItem('sf.tenantId', 'demo-school');
    localStorage.setItem('sf.branchId', branch);
    localStorage.setItem('sf.sessionId', '2025-26');
    localStorage.setItem('sf.userId', 'owner');
    localStorage.setItem('sf.role', 'SHOP_OWNER');
  }, { token, branch, navSwitch });
}


const SAVED_ADMIN_TREE = [
  {
    id: 'admin', label: 'Admin', icon: 'settings', route: '/admin/settings', order: 1, visible: true, roles: [], requiredFeatureFlags: [],
    children: [
      { id: 'admin_0', label: 'Settings', route: '/admin/settings', order: 1, visible: true, roles: [], requiredFeatureFlags: [], children: [] },
      { id: 'admin_1', label: 'Form Builder', route: '/admin/forms', order: 2, visible: true, roles: [], requiredFeatureFlags: [], children: [] },
      { id: 'admin_2', label: 'Menu Builder', route: '/admin/menus', order: 3, visible: true, roles: [], requiredFeatureFlags: [], children: [] },
    ],
  },
];

async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const json = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, message: null }) });
    if (url.match(/\/api\/config\/modules\/([a-z_]+)(?:\?|$)/)) return json({ moduleKey: 'x', disableMode: 'HIDE_NAV_READ_HISTORY', settings: { enabled: true } });
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags, limits: {} });
    if (url.includes('/api/config/settings/categories')) return json({ canEdit: true, categories });
    if (url.includes('/api/config/ui/nav-prefs')) return json({ favorites: [], recent: [] });
    if (url.includes('/api/config/ui/academic-sessions')) return json([{ key: '2025-26', label: '2025-26', current: true }]);
    if (url.includes('/api/config/design-studio/theme')) return json({ organizationId: 'demo-school', branding: { schoolName: 'Demo School' }, colors: {}, typography: {} });
    if (url.includes('/api/config/branches/bootstrap')) return json({ featureEnabled: true, currentBranchKey: 'main', branches: [{ branchKey: 'main', name: 'Main Campus', organizationId: 'demo-school' }] });
    if (url.includes('/api/config/menus')) return json(state.savedMenu ?? []);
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
    document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; });
  });
`;

const sizes = [
  ['desktop', { width: 1440, height: 1000 }],
  ['tablet', { width: 820, height: 1180 }],
  ['mobile', { width: 390, height: 844 }],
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
const shot = async (page, name) => {
  await page.screenshot({ path: join(outDir, name) });
  console.log('wrote', join(outDir, name));
};

async function newPage(viewport, state, navSwitch, ctxOpts = {}) {
  const context = await browser.newContext({ viewport, ...ctxOpts });
  const page = await context.newPage();
  await page.addInitScript(CURSOR_SCRIPT);
  await seedSession(page, 'main', navSwitch);
  await mockApis(page, state);
  return page;
}

async function openSettings(page) {
  await page.goto(`${base}/admin/settings`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Configuration/Settings').first().waitFor({ state: 'attached', timeout: 20000 });
  await page.waitForTimeout(800);
}

const hasNav = async (page, text) => (await page.locator('aside, nav').getByText(text, { exact: true }).count()) > 0;
const COVERED = ['Campuses', 'Subscription', 'Module Settings (Advanced)', 'Form Builder', 'Workflows', 'Automation Rules', 'Menu Builder', 'Localization', 'AI Config', 'Config Audit', 'Design Studio', 'Website CMS', 'Mandatory Disclosure'];
const KEPT = ['Configuration/Settings', 'ID Card Management', 'User & Role Management', 'Certificate Management', 'Reports & Analytics'];

try {
  for (const [label, viewport] of sizes) {
    for (const [phase, sw] of [['before', null], ['after', '1']]) {
      const page = await newPage(viewport, {}, sw);
      await openSettings(page);
      await shot(page, `s8-sidebar-${phase}-${label}.png`);
      await page.context().close();
    }
  }

  {
    const page = await newPage(sizes[0][1], {}, null);
    await openSettings(page);
    for (const t of COVERED) check(await hasNav(page, t), `default: "${t}" is still in the sidebar`);
    await page.context().close();
  }

  {
    const page = await newPage(sizes[0][1], {}, '1');
    await openSettings(page);
    for (const t of COVERED) check(!(await hasNav(page, t)), `switch on: "${t}" is no longer a sidebar entry`);
    for (const t of KEPT) check(await hasNav(page, t), `switch on: "${t}" stays`);
    await page.goto(`${base}/admin/settings/areas/advanced`, { waitUntil: 'domcontentloaded' });
    await page.getByText('Module Settings (Advanced)').first().waitFor({ state: 'attached', timeout: 20000 });
    check(true, 'Advanced area still lists Module Settings (Advanced)');
    await page.goto(`${base}/admin/menus`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    check(page.url().includes('/admin/menus'), 'the /admin/menus route still opens directly');
    await shot(page, 's8-menus-route-still-opens-desktop.png');
    await page.context().close();
  }

  {
    const page = await newPage(sizes[0][1], { savedMenu: SAVED_ADMIN_TREE }, '1');
    await openSettings(page);
    check(await hasNav(page, 'Form Builder'), 'saved tree: Form Builder (listed by the school) stays');
    check(await hasNav(page, 'Menu Builder'), 'saved tree: Menu Builder (listed by the school) stays');
    check(!(await hasNav(page, 'Workflows')), 'saved tree: Workflows (not in the school tree) stays hidden, as before');
    await shot(page, 's8-sidebar-saved-tree-desktop.png');
    await page.context().close();
  }

  {
    const vOpts = process.env.SC_VIDEO ? { recordVideo: { dir: process.env.SC_VIDEO, size: sizes[0][1] } } : {};
    const page = await newPage(sizes[0][1], {}, '1', vOpts);
    await openSettings(page);
    await page.waitForTimeout(1000);
    await page.getByText('Configuration/Settings').first().hover();
    await page.waitForTimeout(600);
    await page.goto(`${base}/admin/settings/areas/advanced`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await page.getByText('Module Settings (Advanced)').first().hover();
    await page.waitForTimeout(900);
    await page.context().close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nall checks passed');
