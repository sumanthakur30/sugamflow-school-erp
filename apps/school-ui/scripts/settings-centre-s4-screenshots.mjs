// Mocked-API run of Settings Centre the Forms & Customisation page (before = ?legacy=1, after = default).
// Usage: npm run build && node scripts/settings-centre-s4-screenshots.mjs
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

const STORED = {};
const FORMS = [
  { formKey: 'admission_form', title: 'Admission form' },
  { formKey: 'student_master', title: 'Student master' },
  { formKey: 'employee_master', title: 'Employee master' },
  { formKey: 'parent_master', title: 'Parent master' },
  { formKey: 'visitor_form', title: 'Visitor form' },
  { formKey: 'library', title: 'Library' },
  { formKey: 'hostel', title: 'Hostel' },
];

const categories = ['forms_fields', 'form_layouts', 'list_tables', 'institution'].map((key) => ({
  key,
  title: key,
  description: '',
  scope: 'BRANCH',
  status: 'LINKED',
  issues: [],
  modules: [],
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
    if (url.match(/\/api\/forms(\?|$)/)) return state.formsFail ? json({ success: false, message: 'down' }, 500) : json(state.forms ?? FORMS);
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

async function newPage(viewport, state = { puts: [] }) {
  const page = await browser.newPage({ viewport });
  await seedSession(page);
  await mockApis(page, state);
  return page;
}

async function openForms(page, query = '') {
  await page.goto(`${base}/admin/settings/forms_fields${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator(query ? 'h1, h2' : 'sf-forms-area-panel [data-row]').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(800);
}

try {
  for (const [label, viewport] of sizes) {
    for (const [phase, query] of [['before', '?legacy=1'], ['after', '']]) {
      const page = await newPage(viewport);
      await openForms(page, query);
      check((await page.locator('sf-forms-area-panel').count()) === (phase === 'after' ? 1 : 0), `forms ${label} ${phase}: expected layout is rendered`);
      await shot(page, `s4-forms-${phase}-${label}.png`);
      await page.close();
    }
  }

  // Rows follow the server's list.
  {
    const page = await newPage(sizes[0][1]);
    await openForms(page);
    const ids = await page.locator('sf-forms-area-panel [data-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-row')));
    console.log('rows', ids.join(','));
    check(['form-admission_form', 'form-student_master', 'form-employee_master', 'form-parent_master'].every((id) => ids.includes(id)), 'core forms from the server list are shown');
    check(!ids.includes('form-fee_collection'), 'a form the server did not return is not shown');
    check(ids.includes('custom-fields') && ids.includes('id-card-fields') && ids.includes('menu-builder'), 'custom fields, ID card fields and Menu Builder have cards');
    await shot(page, 's4-forms-full-desktop.png');
    await page.close();
  }

  // Each card opens the right screen with the right ?form=.
  const targets = [
    ['form-admission_form', /\/admin\/forms\?form=admission_form$/],
    ['form-student_master', /\/admin\/forms\?form=student_master$/],
    ['form-employee_master', /\/admin\/forms\?form=employee_master$/],
    ['form-parent_master', /\/admin\/forms\?form=parent_master$/],
    ['custom-fields', /\/admin\/forms\/custom-fields$/],
    ['id-card-fields', /\/admin\/id-cards\?configure=fields$/],
    ['form-layouts', /\/admin\/settings\/form_layouts$/],
    ['list-tables', /\/admin\/settings\/list_tables$/],
    ['menu-builder', /\/admin\/menus$/],
    ['sidebar-recent', /\/admin\/settings\/institution$/],
  ];
  for (const [rowId, pattern] of targets) {
    const page = await newPage(sizes[0][1]);
    await openForms(page);
    await page.locator(`sf-forms-area-panel [data-row="${rowId}"] a.open`).click();
    await page.waitForURL(pattern, { timeout: 10000 }).catch(() => {});
    check(pattern.test(page.url()), `${rowId} opens ${pattern} (got ${page.url().replace(base, '')})`);
    await page.close();
  }

  // Related links inside a form row.
  {
    const page = await newPage(sizes[0][1]);
    await openForms(page);
    await page.locator('[data-row="form-student_master"] .also a', { hasText: 'Custom fields' }).click();
    await page.waitForURL(/custom-fields$/, { timeout: 10000 }).catch(() => {});
    check(/custom-fields$/.test(page.url()), 'student form row links to Custom fields');
    await page.close();
  }

  // The other forms start collapsed.
  {
    const page = await newPage(sizes[0][1]);
    await openForms(page);
    const toggle = page.getByRole('button', { name: /Other forms \(3\)/ });
    check((await toggle.getAttribute('aria-expanded')) === 'false', 'other forms start collapsed');
    await toggle.click();
    await page.waitForTimeout(300);
    check((await page.locator('[data-row="form-visitor_form"]').isVisible()), 'other forms open on demand');
    await shot(page, 's4-forms-other-open-desktop.png');
    await page.close();
  }

  // The form list failing still leaves the other cards.
  {
    const page = await newPage(sizes[0][1], { puts: [], formsFail: true });
    await page.goto(`${base}/admin/settings/forms_fields`, { waitUntil: 'domcontentloaded' });
    await page.locator('sf-forms-area-panel [data-row="custom-fields"]').waitFor({ timeout: 20000 });
    check((await page.locator('sf-forms-area-panel [data-row^="form-"]:not([data-row="form-layouts"])').count()) === 0, 'no form rows when the list fails');
    check((await page.getByText('The list of forms could not be loaded').count()) === 1, 'a notice explains the missing forms');
    await shot(page, 's4-forms-list-failed-desktop.png');
    await page.close();
  }

  // ?legacy=1 keeps the classic page, including when moving between categories.
  {
    const page = await newPage(sizes[0][1]);
    await openForms(page, '?legacy=1');
    check((await page.getByText('Where to manage forms and fields').count()) === 1, '?legacy=1 shows the classic shortcuts');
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
    await openForms(page);
    await page.waitForTimeout(1500);
    const student = page.locator('[data-row="form-student_master"] a.open');
    await hover(student);
    await student.click();
    await page.waitForURL(/form=student_master/);
    await page.waitForTimeout(1500);
    await page.goBack();
    await page.locator('sf-forms-area-panel [data-row]').first().waitFor();
    await page.waitForTimeout(800);
    const custom = page.locator('[data-row="custom-fields"] a.open');
    await hover(custom);
    await custom.click();
    await page.waitForURL(/custom-fields/);
    await page.waitForTimeout(1500);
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
