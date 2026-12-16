// Mocked-API run of Settings Centre S7 (where changes are saved: whole school, campus, session).
// before = tier switch off (what main does today), after = tier switch on.
// Usage: npm run build && node scripts/settings-centre-s7-scope-tiers-screenshots.mjs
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

async function seedSession(page, branch = 'main') {
  const token = fakeJwt();
  await page.addInitScript(({ token, branch }) => {
    localStorage.setItem('sf.accessToken', token);
    localStorage.setItem('sf.session', JSON.stringify({ shopId: 'demo-school', tenantId: 1, username: 'owner', role: 'SHOP_OWNER', accessToken: token }));
    localStorage.setItem('sf.tenantId', 'demo-school');
    localStorage.setItem('sf.branchId', branch);
    localStorage.setItem('sf.sessionId', '2025-26');
    localStorage.setItem('sf.userId', 'owner');
    localStorage.setItem('sf.role', 'SHOP_OWNER');
  }, { token, branch });
}

/** `state.failSave` makes every module PUT answer 400 with a validation message. */

/** Backend model: rows keyed `module|branch|session`; reads resolve session, then campus, then school-wide. */
function makeBackend({ switchOn }) {
  const rows = new Map();
  rows.set('fee||', { settings: { ...STORED.fee, defaultGstRate: 18 }, updatedAt: '2026-01-05T10:00:00Z' });
  const log = { gets: [], puts: [], deletes: [], peeks: 0, capability: 0 };
  const resolve = (key, branch, session) => {
    for (const [tier, k] of [['SESSION', `${key}|${branch}|${session}`], ['BRANCH', `${key}|${branch}|`], ['ORG', `${key}||`]]) {
      if (rows.has(k)) return { tier, row: rows.get(k) };
    }
    return { tier: 'DEFAULT', row: { settings: { ...STORED[key] } } };
  };
  const doc = (key, branch, session) => {
    const r = resolve(key, branch, session);
    return { moduleKey: key, disableMode: 'HIDE_NAV_READ_HISTORY', resolvedFrom: r.tier, settings: { enabled: true, ...r.row.settings } };
  };
  const peek = (key, branch, session) => ({
    effective: doc(key, branch, session),
    tiers: [
      { tier: 'SESSION', available: true, exists: rows.has(`${key}|${branch}|${session}`), updatedAt: null },
      { tier: 'CAMPUS', available: true, exists: rows.has(`${key}|${branch}|`), updatedAt: null },
      { tier: 'ORG', available: true, exists: rows.has(`${key}||`), updatedAt: null },
    ],
  });
  return { rows, log, doc, peek, switchOn };
}

async function mockApis(page, backend) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const h = req.headers();
    const branch = h['x-branch-id'] || 'main';
    const session = h['x-academic-session-id'] || '2025-26';
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { success: true, data, message: null } : data) });
    if (url.includes('/api/config/modules/catalog/scope-tiers')) {
      backend.log.capability += 1;
      return backend.switchOn ? json({ enabled: true, tiers: ['SESSION', 'CAMPUS', 'ORG'], defaultWriteTier: 'SESSION' }) : json({ success: false, message: 'Not found' }, 404);
    }
    const m = url.match(/\/api\/config\/modules\/([a-z_]+)(?:\?([^#]*))?$/);
    if (m) {
      const key = m[1];
      const q = new URLSearchParams(m[2] || '');
      if (req.method() === 'GET') {
        backend.log.gets.push(url);
        if (q.get('peek') === 'true') {
          backend.log.peeks += 1;
          return json(backend.peek(key, branch, session));
        }
        return json(backend.doc(key, branch, session));
      }
      if (req.method() === 'PUT') {
        const tier = q.get('tier') || 'SESSION';
        const body = req.postDataJSON();
        backend.log.puts.push({ url, tier, branch, body });
        const rowKey = tier === 'ORG' ? `${key}||` : tier === 'CAMPUS' ? `${key}|${branch}|` : `${key}|${branch}|${session}`;
        backend.rows.set(rowKey, { settings: body.settings, updatedAt: new Date().toISOString() });
        return json({ ...body, resolvedFrom: tier === 'CAMPUS' ? 'BRANCH' : tier });
      }
      if (req.method() === 'DELETE') {
        const tier = q.get('tier');
        backend.log.deletes.push({ url, tier, branch });
        const rowKey = tier === 'ORG' ? `${key}||` : tier === 'CAMPUS' ? `${key}|${branch}|` : `${key}|${branch}|${session}`;
        if (!backend.rows.has(rowKey)) return json({ success: false, data: { code: 'NO_OVERRIDE' }, message: 'There is no override stored at that level.' }, 404);
        backend.rows.delete(rowKey);
        return json(backend.peek(key, branch, session));
      }
    }
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags, limits: {} });
    if (url.includes('/api/config/settings/categories')) return json({ canEdit: true, categories });
    if (url.includes('/api/config/ui/nav-prefs')) return json({ favorites: [], recent: [] });
    if (url.includes('/api/config/ui/academic-sessions')) return json([{ key: '2025-26', label: '2025-26', current: true }]);
    if (url.includes('/api/config/design-studio/theme')) return json({ organizationId: 'demo-school', branding: { schoolName: 'Demo School' }, colors: {}, typography: {} });
    if (url.includes('/api/config/branches/bootstrap')) return json({ featureEnabled: true, currentBranchKey: branch, branches: [{ branchKey: 'main', name: 'Main Campus', organizationId: 'demo-school' }, { branchKey: 'north', name: 'North Campus', organizationId: 'demo-school' }] });
    if (url.includes('/api/config/menus')) return json([]);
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

async function newPage(viewport, backend, branch = 'main', ctxOpts = {}) {
  const context = await browser.newContext({ viewport, ...ctxOpts });
  const page = await context.newPage();
  await page.addInitScript(CURSOR_SCRIPT);
  await seedSession(page, branch);
  await mockApis(page, backend);
  return page;
}

async function openFee(page, query = '') {
  await page.goto(`${base}/admin/settings/fee${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#fee-defaultGstRate').waitFor({ state: 'attached', timeout: 20000 });
  await page.waitForTimeout(700);
}

const saveButton = (page) => page.getByRole('button', { name: /^Save changes$/ });

try {
  for (const [label, viewport] of sizes) {
    for (const [phase, on] of [['before', false], ['after', true]]) {
      const backend = makeBackend({ switchOn: on });
      const page = await newPage(viewport, backend);
      await openFee(page);
      check((await page.getByText('Save changes for').count()) === (on ? 1 : 0), `${label} ${phase}: tier choice ${on ? 'shown' : 'hidden'}`);
      await shot(page, `s7-fee-${phase}-${label}.png`);
      await page.context().close();
    }
  }

  // Switch off: requests are exactly what main sends today.
  {
    const backend = makeBackend({ switchOn: false });
    const page = await newPage(sizes[0][1], backend);
    await openFee(page);
    check(backend.log.peeks === 0, 'switch off: no peek read');
    check(backend.log.gets.every((u) => !u.includes('peek')), 'switch off: reads use the plain module URL');
    await page.locator('#fee-defaultGstRate').fill('12');
    await saveButton(page).click();
    await page.waitForTimeout(700);
    check(backend.log.puts.length === 1 && !backend.log.puts[0].url.includes('tier='), 'switch off: save is a plain PUT with no tier');
    check(backend.rows.has('fee|main|2025-26') && backend.rows.size === 2, 'switch off: save writes the campus and session row, as before');
    await page.context().close();
  }

  // Switch on but classic layout: untouched.
  {
    const backend = makeBackend({ switchOn: true });
    const page = await newPage(sizes[0][1], backend);
    await page.goto(`${base}/admin/settings/fee?legacy=1`, { waitUntil: 'domcontentloaded' });
    await page.locator('#fee-defaultGstRate').waitFor({ state: 'attached', timeout: 20000 });
    await page.waitForTimeout(600);
    check(backend.log.capability === 0 && backend.log.peeks === 0, '?legacy=1: classic page never asks about tiers');
    await page.context().close();
  }

  // Switch on: the full flow, with a second campus to prove it is unaffected.
  {
    const backend = makeBackend({ switchOn: true });
    const vOpts = process.env.SC_VIDEO ? { recordVideo: { dir: process.env.SC_VIDEO, size: sizes[0][1] } } : {};
    const page = await newPage(sizes[0][1], backend, 'main', vOpts);
    await openFee(page);
    check(backend.log.peeks >= 1 && backend.rows.size === 1, 'opening the page uses peek and creates no row');
    check((await page.getByText('Inherited from the whole school').count()) === 1, 'shows the value is inherited from the whole school');
    check((await page.locator('#fee-defaultGstRate').inputValue()) === '18', 'shows the school-wide value (18)');
    await shot(page, 's7-flow-1-inherited-desktop.png');

    await page.getByLabel(/This campus, every session/).check();
    await page.locator('#fee-defaultGstRate').fill('12');
    await page.waitForTimeout(300);
    await shot(page, 's7-flow-2-campus-selected-desktop.png');
    await saveButton(page).click();
    await page.waitForTimeout(500);
    check((await page.getByText(/saves the values on this page for this campus in every session/i).count()) === 1, 'wider save asks first and says what it reaches');
    await shot(page, 's7-flow-3-confirm-desktop.png');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForTimeout(900);
    check(backend.log.puts.length === 1 && backend.log.puts[0].tier === 'CAMPUS', 'save went to ?tier=CAMPUS');
    check(backend.rows.has('fee|main|') && !backend.rows.has('fee|main|2025-26'), 'only the campus row was written (no session row)');
    check((await page.getByText(/Inherited from this campus/).count()) === 1, 'now shows inherited from this campus');
    await shot(page, 's7-flow-4-saved-campus-desktop.png');

    const north = await newPage(sizes[0][1], backend, 'north');
    await openFee(north);
    check((await north.locator('#fee-defaultGstRate').inputValue()) === '18', 'other campus still sees 18');
    check((await north.getByText('Inherited from the whole school').count()) === 1, 'other campus still inherits from the whole school');
    await shot(north, 's7-flow-5-other-campus-desktop.png');
    await north.context().close();

    await page.getByRole('button', { name: /Remove values for this campus, every session/ }).click();
    await page.waitForTimeout(400);
    await shot(page, 's7-flow-6-remove-confirm-desktop.png');
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForTimeout(900);
    check(backend.log.deletes.length === 1 && backend.log.deletes[0].tier === 'CAMPUS', 'remove sent DELETE ?tier=CAMPUS');
    check(!backend.rows.has('fee|main|') && backend.rows.has('fee||'), 'campus row gone, school-wide row kept');
    check((await page.locator('#fee-defaultGstRate').inputValue()) === '18', 'value is back to the school-wide 18');
    check((await page.getByText('Inherited from the whole school').count()) === 1, 'shows inherited from the whole school again');
    await shot(page, 's7-flow-7-removed-desktop.png');

    // Default tier saves exactly as before, with no confirm.
    await page.getByLabel(/This campus and session/).check();
    await page.locator('#fee-defaultGstRate').fill('9');
    await saveButton(page).click();
    await page.waitForTimeout(800);
    check(backend.log.puts.length === 2 && !backend.log.puts[1].url.includes('tier='), 'default level saves with a plain PUT and no confirm');
    check((await page.getByText(/Overridden for this campus and session/).count()) === 1, 'shows overridden for this campus and session');
    await shot(page, 's7-flow-8-session-desktop.png');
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
