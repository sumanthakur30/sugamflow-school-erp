// Mocked-API run of the Settings Centre category page shell (before = ?legacy=1, after = default).
// Usage: npm run build && node scripts/settings-centre-s2-screenshots.mjs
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


const FIELDS = {
  fee: [
    { moduleKey: 'fee', key: 'lateFeeEnabled', label: 'Charge late fees', type: 'BOOLEAN', group: 'Late fees', description: 'Add a charge when a fee is paid after its due date.', defaultValue: false },
    { moduleKey: 'fee', key: 'lateFeePerDay', label: 'Late fee per day', type: 'NUMBER', group: 'Late fees', description: 'Amount added for every day a fee is overdue.', defaultValue: 0, min: 0, max: 500 },
    { moduleKey: 'fee', key: 'currency', label: 'Currency', type: 'CHOICE', group: 'Currency and tax', options: ['INR', 'USD', 'AED'], defaultValue: 'INR' },
    { moduleKey: 'fee', key: 'gstEnabled', label: 'Apply GST', type: 'BOOLEAN', group: 'Currency and tax', description: 'Show GST on receipts and bills.', defaultValue: false },
    { moduleKey: 'fee', key: 'gstPercent', label: 'GST percent', type: 'NUMBER', group: 'Currency and tax', defaultValue: 18, min: 0, max: 28 },
    { moduleKey: 'fee', key: 'reminderDays', label: 'Send reminders (days before due)', type: 'LIST', group: 'Reminders', options: ['1', '3', '7'], defaultValue: ['3'] },
    { moduleKey: 'fee', key: 'receiptPrefix', label: 'Receipt prefix', type: 'TEXT', group: 'Receipts', description: 'Printed before the receipt number.', defaultValue: 'RCPT', maxLength: 8 },
  ],
  attendance: [
    { moduleKey: 'attendance', key: 'punchInTime', label: 'School starts at', type: 'TEXT', group: 'School day', defaultValue: '08:00', maxLength: 5 },
    { moduleKey: 'attendance', key: 'lateGraceMinutes', label: 'Late grace (minutes)', type: 'NUMBER', group: 'School day', description: 'Students arriving within this time are not marked late.', defaultValue: 10, min: 0, max: 120 },
    { moduleKey: 'attendance', key: 'notifyParentEnabled', label: 'Tell parents when a student is absent', type: 'BOOLEAN', group: 'Alerts', defaultValue: true },
    { moduleKey: 'attendance', key: 'rosterNotificationChannels', label: 'Alert channels', type: 'LIST', group: 'Alerts', options: ['SMS', 'IN_APP', 'EMAIL'], defaultValue: ['IN_APP'] },
  ],
};
const STORED = {
  fee: { lateFeeEnabled: true, lateFeePerDay: 10, currency: 'INR', gstEnabled: false, gstPercent: 18, reminderDays: ['3'], receiptPrefix: 'RCPT' },
  attendance: { punchInTime: '08:00', lateGraceMinutes: 10, notifyParentEnabled: true, rosterNotificationChannels: ['SMS', 'IN_APP'] },
};

const categories = categoryKeys.map((key) => ({
  key,
  title: key,
  description: '',
  scope: 'BRANCH',
  status: key === 'fee' ? 'ATTENTION' : key === 'attendance' ? 'CONFIGURED' : 'DEFAULT',
  issues: [],
  modules: FIELDS[key] ? [{ moduleKey: key, fields: FIELDS[key] }] : [],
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
      if (state.failSave) return json({ success: false, message: 'Late fee per day must be between 0 and 500.' }, 400);
      return json(req.postDataJSON());
    }
    if (moduleMatch) {
      const key = moduleMatch[1];
      return json({ moduleKey: key, disableMode: 'HIDE_NAV_READ_HISTORY', settings: { enabled: true, ...(STORED[key] ?? {}) } });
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
    document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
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

async function openCategory(page, key, query = '') {
  await page.goto(`${base}/admin/settings/${key}${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator(key === 'fee' ? '#fee-lateFeePerDay' : '#attendance-lateGraceMinutes').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
}

async function editFee(page) {
  await page.locator('#fee-lateFeePerDay').fill('25');
  await page.locator('#fee-gstEnabled').check();
  await page.locator('label.sc-check', { hasText: '7' }).locator('input').check();
  await page.locator('#fee-receiptPrefix').fill('SCH');
}

const saveButton = (page) => page.getByRole('button', { name: /^Save changes$/ });

try {
  for (const [label, viewport] of sizes) {
    for (const key of ['fee', 'attendance']) {
      for (const [phase, query] of [['before', '?legacy=1'], ['after', '']]) {
        const page = await browser.newPage({ viewport });
        await seedSession(page);
        await mockApis(page, { puts: [] });
        await openCategory(page, key, query);
        check((await page.locator('sf-settings-centre-shell').count()) === (phase === 'after' ? 1 : 0), `${key} ${label} ${phase}: expected layout is rendered`);
        await shot(page, `s2-${key}-${phase}-${label}.png`);
        await page.close();
      }
    }
  }

  // Same edits in both layouts must send byte-identical PUT bodies.
  const bodies = {};
  for (const [phase, query] of [['legacy', '?legacy=1'], ['shell', '']]) {
    const state = { puts: [] };
    const page = await browser.newPage({ viewport: sizes[0][1] });
    await seedSession(page);
    await mockApis(page, state);
    await openCategory(page, 'fee', query);
    await editFee(page);
    if (phase === 'shell') await shot(page, 's2-fee-dirty-desktop.png');
    await saveButton(page).click();
    await page.getByText(/^Saved\./).waitFor({ timeout: 10000 });
    if (phase === 'shell') await shot(page, 's2-fee-saved-desktop.png');
    bodies[phase] = state.puts;
    await page.close();
  }
  check(bodies.legacy.length === 1 && bodies.shell.length === 1, 'one PUT per save in both layouts');
  check(JSON.stringify(bodies.legacy) === JSON.stringify(bodies.shell), 'shell sends the same PUT body as the classic page');
  console.log('PUT body (shell):', JSON.stringify(bodies.shell[0]?.body?.settings));

  // A failed save keeps what was typed, shows the server message and keeps Save available.
  for (const [phase, query] of [['legacy', '?legacy=1'], ['shell', '']]) {
    const state = { puts: [], failSave: true };
    const page = await browser.newPage({ viewport: sizes[0][1] });
    await seedSession(page);
    await mockApis(page, state);
    await openCategory(page, 'fee', query);
    await editFee(page);
    await saveButton(page).click();
    await page.getByText('Late fee per day must be between 0 and 500.').first().waitFor({ timeout: 10000 });
    check((await page.locator('#fee-lateFeePerDay').inputValue()) === '25', `${phase}: typed value kept after failed save`);
    check((await page.locator('#fee-receiptPrefix').inputValue()) === 'SCH', `${phase}: other typed values kept after failed save`);
    check(await saveButton(page).isEnabled(), `${phase}: Save stays available after failed save`);
    if (phase === 'shell') await shot(page, 's2-fee-save-error-desktop.png');
    await page.close();
  }

  // Client validation blocks Save in the shell, with the message next to the field.
  {
    const page = await browser.newPage({ viewport: sizes[0][1] });
    await seedSession(page);
    await mockApis(page, { puts: [] });
    await openCategory(page, 'fee');
    await page.locator('#fee-gstPercent').fill('99');
    check(await saveButton(page).isDisabled(), 'shell: Save disabled while a field is invalid');
    check((await page.locator('sf-settings-field [role="alert"]').count()) > 0, 'shell: inline error shown next to the field');
    await shot(page, 's2-fee-invalid-desktop.png');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(600);
    check((await page.locator('#fee-gstPercent').inputValue()) === '18', 'shell: Cancel restores stored values');
    await page.close();
  }

  // ?legacy=1 survives moving to another category.
  {
    const page = await browser.newPage({ viewport: sizes[0][1] });
    await seedSession(page);
    await mockApis(page, { puts: [] });
    await openCategory(page, 'fee', '?legacy=1');
    await page.locator('.sc-cat', { hasText: 'attendance' }).click();
    await page.locator('#attendance-lateGraceMinutes').waitFor();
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
    await mockApis(page, { puts: [], failSave: true });
    await openCategory(page, 'fee');
    await page.waitForTimeout(1000);
    const field = page.locator('#fee-lateFeePerDay');
    const box = await field.boundingBox();
    await page.mouse.move(box.x + 20, box.y + 10, { steps: 15 });
    await field.fill('25');
    await page.waitForTimeout(800);
    await page.locator('#fee-gstEnabled').check();
    await page.waitForTimeout(800);
    const save = saveButton(page);
    const sb = await save.boundingBox();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2, { steps: 20 });
    await save.click();
    await page.getByText('Late fee per day must be between 0 and 500.').first().waitFor();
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
