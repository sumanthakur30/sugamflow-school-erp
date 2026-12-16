// Mocked-API run of Settings Centre typed controls, field status and the leave-page guard (before = ?legacy=1, after = default).
// Usage: npm run build && node scripts/settings-centre-s3-screenshots.mjs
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

/** `state.failSave` makes every module PUT answer 400 with a validation message. */
async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { success: true, data, message: null } : data) });
    const moduleMatch = url.match(/\/api\/config\/modules\/([a-z_]+)(?:\?|$)/);
    if (moduleMatch && req.method() === 'PUT') {
      state.puts.push({ moduleKey: moduleMatch[1], body: req.postDataJSON() });
      if (state.failSave) return json({ success: false, message: 'GST rate must be between 0 and 28.' }, 400);
      return json(req.postDataJSON());
    }
    if (moduleMatch) {
      const key = moduleMatch[1];
      return json({ moduleKey: key, disableMode: 'HIDE_NAV_READ_HISTORY', settings: { enabled: state.moduleEnabled?.[key] ?? true, ...(STORED[key] ?? {}) } });
    }
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags, limits: {} });
    if (url.includes('/api/config/settings/categories')) return json({ canEdit: true, categories });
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

const READY = { fee: '#fee-defaultGstRate', attendance: '#attendance-punchInTime', student: '#student-maxGuardians', communication: '#communication-smsEnabled' };
async function openCategory(page, key, query = '') {
  await page.goto(`${base}/admin/settings/${key}${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator(READY[key]).waitFor({ state: 'attached', timeout: 20000 });
  await page.waitForTimeout(600);
}

async function newPage(viewport, state = { puts: [] }) {
  const page = await browser.newPage({ viewport });
  await seedSession(page);
  await mockApis(page, state);
  return page;
}

const saveButton = (page) => page.getByRole('button', { name: /^Save changes$/ });

async function editFee(page) {
  await page.locator('#fee-defaultGstRate').fill('12');
  await page.locator('label:has(#fee-requireCollectionApproval)').click();
  await page.locator('label.opt', { hasText: 'SMS' }).first().click();
  await page.locator('#fee-bulkDemandBatchSize').fill('200');
}

try {
  for (const [label, viewport] of sizes) {
    for (const key of ['fee', 'attendance', 'student', 'communication']) {
      for (const [phase, query] of [['before', '?legacy=1'], ['after', '']]) {
        const page = await newPage(viewport);
        await openCategory(page, key, query);
        check((await page.locator('sf-settings-centre-shell').count()) === (phase === 'after' ? 1 : 0), `${key} ${label} ${phase}: expected layout is rendered`);
        await shot(page, `s3-${key}-${phase}-${label}.png`);
        if (key === 'student') {
          await page.getByText('Student masters', { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
          await page.waitForTimeout(400);
          await shot(page, `s3-student-lists-${phase}-${label}.png`);
        }
        await page.close();
      }
    }
  }

  // Control types in the new layout.
  {
    const page = await newPage(sizes[0][1]);
    await openCategory(page, 'fee');
    check((await page.locator('input[role="switch"]#fee-gstEnabled').count()) === 1, 'boolean is a toggle switch');
    check((await page.locator('input[type="number"]#fee-defaultGstRate').count()) === 1, 'number is a number input');
    check((await page.locator('sf-settings-list-input label.opt').count()) === 4, 'fixed list is a multi-select of its options');
    await page.close();
    const att = await newPage(sizes[0][1]);
    await openCategory(att, 'attendance');
    check((await att.locator('input[type="time"]#attendance-punchInTime').inputValue()) === '08:30', 'clock time is a time picker showing the stored time');
    await att.close();
    const comm = await newPage(sizes[0][1]);
    await openCategory(comm, 'communication');
    check((await comm.getByText('Not yet in use').count()) >= 1, 'unused setting is marked "Not yet in use"');
    await comm.getByRole('button', { name: /More about/ }).first().click();
    await comm.waitForTimeout(300);
    await shot(comm, 's3-communication-status-help-desktop.png');
    await comm.close();
  }

  // Module availability sits in an Advanced disclosure, closed by default.
  {
    const page = await newPage(sizes[0][1]);
    await openCategory(page, 'fee');
    const toggle = page.getByRole('button', { name: /Advanced: module availability/ });
    check((await toggle.getAttribute('aria-expanded')) === 'false', 'module availability is collapsed by default');
    await toggle.click();
    await page.waitForTimeout(300);
    check((await toggle.getAttribute('aria-expanded')) === 'true', 'module availability opens on demand');
    await shot(page, 's3-fee-advanced-open-desktop.png');
    await page.close();
  }

  // Same edits in both layouts must send identical PUT bodies.
  const bodies = {};
  for (const [phase, query] of [['legacy', '?legacy=1'], ['shell', '']]) {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await openCategory(page, 'fee', query);
    if (phase === 'legacy') {
      await page.locator('#fee-defaultGstRate').fill('12');
      await page.locator('#fee-requireCollectionApproval').check();
      await page.locator('label.sc-check', { hasText: 'SMS' }).first().locator('input').check();
      await page.locator('#fee-bulkDemandBatchSize').fill('200');
    } else {
      await editFee(page);
      await shot(page, 's3-fee-dirty-desktop.png');
    }
    await saveButton(page).click();
    await page.getByText(/^Saved\./).waitFor({ timeout: 10000 });
    bodies[phase] = state.puts;
    await page.close();
  }
  check(bodies.legacy.length === 1 && bodies.shell.length === 1, 'one PUT per save in both layouts');
  check(JSON.stringify(bodies.legacy) === JSON.stringify(bodies.shell), 'new controls send the same PUT body as the classic page');
  console.log('PUT body (shell):', JSON.stringify(bodies.shell[0]?.body?.settings));

  // Attendance time picker sends the same HH:mm text as the text box did.
  for (const [phase, query] of [['legacy', '?legacy=1'], ['shell', '']]) {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await openCategory(page, 'attendance', query);
    await page.locator('#attendance-punchInTime').fill('09:00');
    await saveButton(page).click();
    await page.getByText(/^Saved\./).waitFor({ timeout: 10000 });
    bodies[`att-${phase}`] = state.puts;
    await page.close();
  }
  check(JSON.stringify(bodies['att-legacy']) === JSON.stringify(bodies['att-shell']), 'time picker sends the same PUT body as the text box');

  // A failed save keeps what was typed.
  {
    const state = { puts: [], failSave: true };
    const page = await newPage(sizes[0][1], state);
    await openCategory(page, 'fee');
    await editFee(page);
    await saveButton(page).click();
    await page.getByText('GST rate must be between 0 and 28.').first().waitFor({ timeout: 10000 });
    check((await page.locator('#fee-defaultGstRate').inputValue()) === '12', 'typed number kept after failed save');
    check(await page.locator('#fee-requireCollectionApproval').isChecked(), 'toggle kept after failed save');
    check(await saveButton(page).isEnabled(), 'Save stays available after failed save');
    await page.close();
  }

  // Leave-page guard: in-app navigation and tab close.
  {
    const page = await newPage(sizes[0][1]);
    await openCategory(page, 'fee');
    let dialogs = 0;
    page.on('dialog', (d) => { dialogs++; d.dismiss(); });
    await page.locator('#fee-defaultGstRate').fill('12');
    await page.locator('.sc-cat', { hasText: 'Attendance' }).first().click();
    const confirmDialog = page.getByRole('alertdialog');
    await confirmDialog.waitFor({ timeout: 5000 });
    await shot(page, 's3-fee-leave-confirm-desktop.png');
    await confirmDialog.getByRole('button', { name: /^Stay|Cancel/ }).first().click();
    await page.waitForTimeout(500);
    check(page.url().includes('/settings/fee'), 'staying keeps the page and the typed value');
    check((await page.locator('#fee-defaultGstRate').inputValue()) === '12', 'typed value kept after choosing to stay');
    await page.locator('.sc-cat', { hasText: 'Attendance' }).first().click();
    await confirmDialog.waitFor({ timeout: 5000 });
    await confirmDialog.getByRole('button', { name: /^Leave/ }).click();
    await page.locator(READY.attendance).waitFor({ state: 'attached', timeout: 10000 });
    check(page.url().includes('/settings/attendance'), 'leaving discards edits and moves on');
    await page.close();

    const clean = await newPage(sizes[0][1]);
    await openCategory(clean, 'fee');
    await clean.locator('.sc-cat', { hasText: 'Attendance' }).first().click();
    await clean.locator(READY.attendance).waitFor({ state: 'attached', timeout: 10000 });
    check((await clean.getByRole('alertdialog').count()) === 0, 'no prompt when nothing is edited');
    await clean.close();

    const unload = await newPage(sizes[0][1]);
    await openCategory(unload, 'fee');
    const prevented = async () => unload.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    check((await prevented()) === false, 'closing a clean page is not blocked');
    await unload.locator('#fee-defaultGstRate').fill('12');
    check((await prevented()) === true, 'closing a page with unsaved edits asks the browser to confirm');
    await unload.getByRole('button', { name: 'Cancel' }).click();
    await unload.waitForTimeout(500);
    check((await prevented()) === false, 'Cancel clears the unsaved state');
    await unload.close();
  }

  // ?legacy=1 survives moving between categories.
  {
    const page = await newPage(sizes[0][1]);
    await openCategory(page, 'fee', '?legacy=1');
    await page.locator('.sc-cat', { hasText: 'Attendance' }).first().click();
    await page.locator(READY.attendance).waitFor({ state: 'attached' });
    check(page.url().includes('legacy=1') && (await page.locator('sf-settings-centre-shell').count()) === 0, '?legacy=1 kept when switching category');
    await page.close();
  }

  if (videoDir) {
    mkdirSync(videoDir, { recursive: true });
    const viewport = { width: 1280, height: 800 };
    const ctx = await browser.newContext({ viewport, recordVideo: { dir: videoDir, size: viewport } });
    const page = await ctx.newPage();
    await page.addInitScript(CURSOR_SCRIPT);
    await seedSession(page);
    await mockApis(page, { puts: [] });
    const hover = async (loc) => {
      const b = await loc.boundingBox();
      await page.mouse.move(b.x + Math.min(24, b.width / 2), b.y + b.height / 2, { steps: 15 });
    };
    await openCategory(page, 'attendance');
    await page.waitForTimeout(1200);
    const time = page.locator('#attendance-punchInTime');
    await hover(time);
    await time.fill('09:00');
    await page.waitForTimeout(800);
    const chips = page.locator('label.opt', { hasText: 'EMAIL' }).first();
    await hover(chips);
    await chips.click();
    await page.waitForTimeout(800);
    const cat = page.locator('.sc-cat', { hasText: 'Fees' }).first();
    await hover(cat);
    await cat.click();
    await page.getByRole('alertdialog').waitFor();
    await page.waitForTimeout(1500);
    const stay = page.getByRole('alertdialog').getByRole('button', { name: /^Stay|Cancel/ }).first();
    await hover(stay);
    await stay.click();
    await page.waitForTimeout(800);
    await page.goto(`${base}/admin/settings/communication`, { waitUntil: 'domcontentloaded' });
    await page.locator(READY.communication).waitFor({ state: 'attached' });
    await page.waitForTimeout(800);
    const help = page.getByRole('button', { name: /More about/ }).first();
    await hover(help);
    await help.click();
    await page.waitForTimeout(2000);
    await ctx.close();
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
