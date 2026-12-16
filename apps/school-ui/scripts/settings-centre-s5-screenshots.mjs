// Mocked-API run of Settings Centre the Advanced configuration editor (/admin/modules).
// Usage: SC_BEFORE_DIST=<build of main>/browser node scripts/settings-centre-s5-screenshots.mjs  (after = dist/school-ui/browser)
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

function startStaticServer(distRoot) {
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


const catalog = JSON.parse(readFileSync(join(__dirname, '../src/app/features/settings-centre/testdata/settings-field-catalog.json'), 'utf8'));
const MODULE_KEYS = ['admission', 'student', 'attendance', 'exam', 'fee', 'staff', 'communication'];
const ENTRIES = Object.fromEntries(MODULE_KEYS.map((m) => [m, { title: m, configurable: true, fields: catalog[m] ?? [], disableModes: [], dependents: [] }]));

function storedFor(moduleKey) {
  const settings = { enabled: true };
  for (const f of catalog[moduleKey] ?? []) settings[f.key] = f.defaultValue;
  if (moduleKey === 'attendance') {
    Object.assign(settings, {
      punchInTime: '08:30',
      rosterNotificationChannels: ['SMS', 'IN_APP'],
      formKey: 'attendance_form',
      workflowKey: 'attendance_approval',
      requiredFeatureFlag: 'FEATURE_ATTENDANCE',
      customThing: { retries: 3, targets: ['a', 'b'], nested: { on: true } },
    });
  }
  return settings;
}

const flags2 = flags;
async function mockApis(page, state) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { success: true, data, message: null } : data) });
    if (url.match(/\/api\/config\/modules\/catalog\/schema/)) return json(ENTRIES);
    if (url.match(/\/api\/config\/modules(\?|$)/)) return json(MODULE_KEYS);
    const moduleMatch = url.match(/\/api\/config\/modules\/([a-z_]+)(?:\?|$)/);
    if (moduleMatch && req.method() === 'PUT') {
      state.puts.push({ moduleKey: moduleMatch[1], body: req.postDataJSON() });
      if (state.failSave) return json({ success: false, data: ['Edit lock window (minutes): Must be at most 1440'], message: 'Not saved. Edit lock window (minutes): Must be at most 1440' }, 400);
      return json(req.postDataJSON());
    }
    if (moduleMatch) {
      const key = moduleMatch[1];
      return json({ moduleKey: key, organizationId: 'demo-school', branchId: 'main', academicSessionId: '2025-26', disableMode: 'HIDE_NAV_READ_HISTORY', settings: storedFor(key) });
    }
    if (url.includes('/api/subscription/tenants/current/entitlements')) return json({ planId: 'demo', featureFlags: flags2, limits: {} });
    if (url.includes('/api/config/settings/categories')) return json({ canEdit: true, categories: [] });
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

const beforeDist = process.env.SC_BEFORE_DIST || '';
const afterServer = await startStaticServer(distRoot);
const beforeServer = beforeDist ? await startStaticServer(beforeDist) : null;
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME || '/usr/local/bin/google-chrome' });
const shot = async (page, name) => {
  await page.screenshot({ path: join(outDir, name) });
  console.log('wrote', join(outDir, name));
};

async function newPage(viewport, state = { puts: [] }) {
  const page = await browser.newPage({ viewport });
  await seedSession(page);
  await mockApis(page, state);
  return page;
}

async function open(page, base, query = '?module=attendance') {
  await page.goto(`${base}/admin/modules${query}`, { waitUntil: 'domcontentloaded' });
  if (base === beforeServer?.base) {
    await page.getByRole('button', { name: /^attendance$/ }).click();
  }
  await page.getByRole('heading', { name: 'attendance settings' }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}

const save = (page) => page.getByRole('button', { name: /^Save$/ });
async function oldRow(page, key) {
  const idx = await page.locator('.subpanel').evaluateAll((els, k) => els.findIndex((e) => e.querySelector('input[readonly]')?.value === k), key);
  return page.locator('.subpanel').nth(idx);
}
const row = (page, key) => page.locator(`#ms-row-${key}`);

try {
  if (beforeServer) {
    for (const [label, viewport] of sizes) {
      const page = await newPage(viewport);
      await open(page, beforeServer.base);
      await shot(page, `s5-modules-before-${label}.png`);
      await page.close();
    }
  }
  for (const [label, viewport] of sizes) {
    const page = await newPage(viewport);
    await open(page, afterServer.base);
    await shot(page, `s5-modules-after-${label}.png`);
    await page.close();
  }

  // Warning banner names the campus and session; counts are shown.
  {
    const page = await newPage(sizes[0][1]);
    await open(page, afterServer.base);
    const banner = await page.locator('.ms-warning').innerText();
    check(banner.includes('Main Campus') && banner.includes('2025-26') && /bypass the guided pages/i.test(banner), 'banner names the campus and session being edited');
    check((await page.getByText(/keys: \d+ typed, 4 custom, 1 platform/).count()) === 1, 'typed, custom and platform key counts are shown');
    check((await page.locator('.ms-modules .ms-chip-count').first().innerText()).includes('typed'), 'module chips show typed counts');
    await page.close();
  }

  // Deep link: module and key.
  {
    const page = await newPage(sizes[0][1]);
    await open(page, afterServer.base, '?module=attendance&key=customThing');
    check(await row(page, 'customThing').evaluate((el) => el.classList.contains('ms-focus')), 'deep link highlights the key');
    check(await page.evaluate(() => document.activeElement?.closest('#ms-row-customThing') !== null), 'deep link focuses the key editor');
    await shot(page, 's5-modules-deeplink-desktop.png');
    await page.close();
  }

  // Search and filters.
  {
    const page = await newPage(sizes[0][1]);
    await open(page, afterServer.base);
    await page.getByPlaceholder('Search keys, labels or values').fill('escalation');
    check((await page.locator('.ms-row').count()) === 1 && (await row(page, 'escalationMinutes').count()) === 1, 'search matches the catalog label');
    await page.getByPlaceholder('Search keys, labels or values').fill('attendance_approval');
    check((await row(page, 'workflowKey').count()) === 1 && (await page.locator('.ms-row').count()) === 1, 'search matches value text');
    await page.getByPlaceholder('Search keys, labels or values').fill('');
    await page.getByRole('button', { name: /^Custom/ }).click();
    await page.waitForTimeout(300);
    const customKeys = await page.locator('.ms-row .ms-key').allInnerTexts();
    console.log('custom keys:', customKeys.join(','));
    check(customKeys.includes('customThing') && !customKeys.includes('enabled') && !customKeys.includes('punchInTime'), 'Custom filter shows only custom keys');
    await shot(page, 's5-modules-custom-filter-desktop.png');
    await page.close();
  }

  // Same edits in the old editor and the new one send identical bodies; unknown keys survive.
  if (beforeServer) {
    const bodies = {};
    for (const [name, srv] of [['before', beforeServer], ['after', afterServer]]) {
      const state = { puts: [] };
      const page = await newPage(sizes[0][1], state);
      await open(page, srv.base);
      if (name === 'before') {
        await (await oldRow(page, 'lockWindowMinutes')).locator('input[type=number]').fill('20');
        await (await oldRow(page, 'formKey')).locator('input:not([readonly])').fill('attendance_form_v2');
      } else {
        await row(page, 'lockWindowMinutes').locator('input[type=number]').fill('20');
        await row(page, 'formKey').locator('input').first().fill('attendance_form_v2');
      }
      await save(page).click();
      await page.waitForTimeout(800);
      bodies[name] = state.puts;
      await page.close();
    }
    check(bodies.before.length === 1 && bodies.after.length === 1, 'one PUT per save in both editors');
    check(JSON.stringify(bodies.before) === JSON.stringify(bodies.after), 'new editor sends the same PUT body as the old one');
    const settings = bodies.after[0]?.body?.settings ?? {};
    check(JSON.stringify(settings.customThing) === JSON.stringify(storedFor('attendance').customThing) && settings.workflowKey === 'attendance_approval' && settings.requiredFeatureFlag === 'FEATURE_ATTENDANCE', 'unknown keys are preserved on save');
    check(settings.lockWindowMinutes === 20 && settings.formKey === 'attendance_form_v2', 'edited values are saved');
  }

  // Changes summary, then save.
  {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await open(page, afterServer.base);
    check(await save(page).isDisabled(), 'Save is disabled until something changes');
    await row(page, 'lockWindowMinutes').locator('input[type=number]').fill('20');
    await row(page, 'formKey').locator('input').first().fill('attendance_form_v2');
    const summary = await page.locator('.ms-summary').innerText();
    check(summary.includes('2 unsaved changes') && summary.includes('lockWindowMinutes') && summary.includes('formKey'), 'summary lists the changed keys');
    await shot(page, 's5-modules-changes-summary-desktop.png');
    await save(page).click();
    await page.getByText('attendance settings saved').waitFor({ timeout: 8000 });
    check((await page.locator('.ms-summary').count()) === 0, 'summary clears after save');
    await page.close();
  }

  // Removing a key asks first, naming the key and its value.
  {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await open(page, afterServer.base);
    await row(page, 'workflowKey').getByRole('button', { name: 'Remove key' }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 5000 });
    const text = await dialog.innerText();
    check(text.includes('workflowKey') && text.includes('"attendance_approval"'), 'remove confirm names the key and its value');
    await shot(page, 's5-modules-remove-confirm-desktop.png');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    check((await row(page, 'workflowKey').count()) === 1, 'cancelling keeps the key');
    await row(page, 'workflowKey').getByRole('button', { name: 'Remove key' }).click();
    await dialog.getByRole('button', { name: 'Remove key' }).click();
    await page.waitForTimeout(300);
    check((await row(page, 'workflowKey').count()) === 0, 'confirming removes the row');
    check((await page.locator('.ms-summary').innerText()).includes('Removed: workflowKey'), 'summary lists the removed key');
    await save(page).click();
    await page.getByText('attendance settings saved').waitFor({ timeout: 8000 });
    check(state.puts.length === 1 && !('workflowKey' in state.puts[0].body.settings) && 'formKey' in state.puts[0].body.settings, 'only the removed key is missing from the saved body');
    await page.close();
  }

  // Bad JSON stops the save and marks the row.
  {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await open(page, afterServer.base);
    await row(page, 'customThing').locator('textarea').fill('{ "retries": ');
    await save(page).click();
    await page.waitForTimeout(500);
    check(state.puts.length === 0, 'no request is sent while JSON is invalid');
    check(await row(page, 'customThing').evaluate((el) => el.classList.contains('ms-invalid')), 'the invalid row is highlighted');
    check((await row(page, 'customThing').locator('[role=alert]').innerText()).startsWith('Not valid JSON'), 'the row says what is wrong');
    await shot(page, 's5-modules-invalid-json-desktop.png');
    await page.close();
  }

  // Catalog rules block the save before the server is asked; server problems map to the row.
  {
    const state = { puts: [], failSave: true };
    const page = await newPage(sizes[0][1], state);
    await open(page, afterServer.base);
    await row(page, 'lockWindowMinutes').locator('input[type=number]').fill('5000');
    check((await row(page, 'lockWindowMinutes').locator('[role=alert]').innerText()).includes('at most'), 'catalog limit is checked before save');
    await save(page).click();
    check(state.puts.length === 0, 'out-of-range value is not sent');
    await row(page, 'lockWindowMinutes').locator('input[type=number]').fill('1400');
    await save(page).click();
    await page.waitForTimeout(800);
    check(state.puts.length === 1, 'valid-looking value is sent');
    check((await row(page, 'lockWindowMinutes').locator('[role=alert]').innerText()).includes('Must be at most 1440'), 'server problem is shown on its row');
    check((await row(page, 'lockWindowMinutes').locator('input[type=number]').inputValue()) === '1400', 'typed value is kept after a failed save');
    await page.close();
  }

  // Add key, with a type.
  {
    const state = { puts: [] };
    const page = await newPage(sizes[0][1], state);
    await open(page, afterServer.base);
    await page.getByRole('button', { name: 'Add key' }).click();
    await page.getByRole('alertdialog').getByRole('textbox').fill('myFlag');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Add' }).click();
    await row(page, 'myFlag').waitFor();
    await row(page, 'myFlag').locator('select').selectOption('boolean');
    await row(page, 'myFlag').locator('label.toggle').click();
    await save(page).click();
    await page.getByText('attendance settings saved').waitFor({ timeout: 8000 });
    check(state.puts[0].body.settings.myFlag === true, 'a new boolean key is saved as true');
    await page.close();
  }

  // Leaving with unsaved changes asks.
  {
    const page = await newPage(sizes[0][1]);
    await open(page, afterServer.base);
    await row(page, 'lockWindowMinutes').locator('input[type=number]').fill('20');
    await page.locator('.ms-modules button', { hasText: /^\s*fee/ }).first().click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor({ timeout: 5000 });
    await shot(page, 's5-modules-switch-confirm-desktop.png');
    await dialog.getByRole('button', { name: 'Stay' }).click();
    check((await row(page, 'lockWindowMinutes').locator('input[type=number]').inputValue()) === '20', 'staying keeps the edit');
    const prevented = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    check(prevented, 'closing the tab with unsaved edits asks to confirm');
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
      await page.mouse.move(b.x + Math.min(40, b.width / 2), b.y + b.height / 2, { steps: 15 });
    };
    await open(page, afterServer.base, '?module=attendance&key=customThing');
    await page.waitForTimeout(1500);
    const search = page.getByPlaceholder('Search keys, labels or values');
    await hover(search);
    await search.fill('lock');
    await page.waitForTimeout(1000);
    const num = row(page, 'lockWindowMinutes').locator('input[type=number]');
    await hover(num);
    await num.fill('20');
    await page.waitForTimeout(1200);
    await search.fill('');
    const json = row(page, 'customThing').locator('textarea');
    await hover(json);
    await json.fill('{ "retries": ');
    await save(page).hover();
    await save(page).click();
    await page.waitForTimeout(1500);
    await json.fill('{"retries":4}');
    await page.waitForTimeout(800);
    await save(page).click();
    await page.waitForTimeout(1500);
    const rm = row(page, 'workflowKey').getByRole('button', { name: 'Remove key' });
    await hover(rm);
    await rm.click();
    await page.getByRole('alertdialog').waitFor();
    await page.waitForTimeout(1800);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(800);
    await ctx.close();
  }
} finally {
  await browser.close();
  afterServer.server.close();
  beforeServer?.server.close();
}
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nall checks passed');
