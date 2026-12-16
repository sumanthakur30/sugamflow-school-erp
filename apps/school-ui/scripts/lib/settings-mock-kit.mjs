// Shared helpers for the mocked-API Playwright scripts (settings-centre-s6-*.mjs).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
export const distRoot = join(here, '../../dist/school-ui/browser');
export const outDir = process.env.SC_MEDIA || '/cursor/stores/self/media/settings-centre';
export const videoDir = process.env.SC_VIDEO || '';
mkdirSync(outDir, { recursive: true });

const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

export function startStaticServer(root = distRoot) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = join(root, urlPath === '/' ? 'index.html' : urlPath);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = join(root, 'index.html');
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

export const FLAGS = Object.fromEntries(
  ['ATTENDANCE', 'STUDENT_MASTER', 'FEE', 'EXAM', 'OFFLINE_MODE', 'ADMISSION', 'STAFF_MASTER', 'REPORT_BUILDER', 'FORM_BUILDER', 'WORKFLOW_BUILDER', 'RULE_ENGINE', 'ADMIN_CONFIG', 'AUDIT_LOGS', 'WHITE_LABEL', 'WEBSITE_CMS', 'MULTI_BRANCH', 'CBSE_COMPLIANCE', 'AI'].map((k) => [`FEATURE_${k}`, true]),
);

export async function seedSession(page) {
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


export const CURSOR_SCRIPT = `
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div');
    dot.style.cssText = 'position:fixed;z-index:2147483647;width:16px;height:16px;border-radius:50%;background:rgba(220,38,38,.75);border:2px solid #fff;pointer-events:none;left:-20px;top:-20px;transform:translate(-50%,-50%)';
    document.body.appendChild(dot);
    document.addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; });
  });
`;


export const sizes = [
  ['desktop', { width: 1440, height: 1000 }],
  ['tablet', { width: 820, height: 1180 }],
  ['mobile', { width: 390, height: 844 }],
];

export const failures = [];
export function check(ok, message) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${message}`);
  if (!ok) failures.push(message);
}

export async function launch() {
  return chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROME || '/usr/local/bin/google-chrome' });
}

export function jsonReply(route, data, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 200 ? { success: true, data, message: null } : data) });
}

/** Answers the app shell calls every page makes. Returns true when the request was handled. */
export function shellApis(route, url) {
  const json = (d) => jsonReply(route, d);
  if (url.includes('/api/subscription/tenants/current/entitlements')) { json({ planId: 'demo', featureFlags: FLAGS, limits: {} }); return true; }
  if (url.includes('/api/config/ui/nav-prefs')) { json({ favorites: [], recent: [] }); return true; }
  if (url.includes('/api/config/ui/academic-sessions')) { json([{ key: '2025-26', label: '2025-26', current: true }]); return true; }
  if (url.includes('/api/config/design-studio/theme')) { json({ organizationId: 'demo-school', branding: { schoolName: 'Demo School' }, colors: {}, typography: {} }); return true; }
  if (url.includes('/api/config/branches/bootstrap')) { json({ featureEnabled: true, currentBranchKey: 'main', branches: [{ branchKey: 'main', name: 'Main Campus', organizationId: 'demo-school' }] }); return true; }
  if (url.includes('/api/config/menus')) { json([]); return true; }
  return false;
}

export function exitWithResult() {
  if (failures.length) {
    console.error(`\n${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log('\nall checks passed');
}
