import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, createReadStream, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distRoot = join(__dirname, '../dist/school-ui/browser');
const outDir =
  process.env.AS3_MEDIA ||
  '/cursor/stores/self/media/attendance-settings-audit';
mkdirSync(outDir, { recursive: true });

const mime = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = join(distRoot, urlPath === '/' ? 'index.html' : urlPath);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(distRoot, 'index.html');
      }
      res.writeHead(200, { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

function fakeJwt() {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: 'owner',
      shopId: 'demo-school',
      tenantId: 1,
      role: 'SHOP_OWNER',
      permissions: ['MANAGE_INSTITUTION_SETTINGS'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString('base64url');
  return `${header}.${payload}.x`;
}

const attendanceDoc = {
  moduleKey: 'attendance',
  disableMode: 'HIDE_NAV_READ_HISTORY',
  settings: {
    enabled: true,
    enableAttendanceRules: true,
    punchInTime: '08:00',
    punchOutTime: '15:00',
    punchOutMinGapMinutes: 5,
    lateTitle: 'Late mark',
    markLateAfter: '08:00',
    lateCutoffTime: '08:00',
    halfDayTitle: 'Half Day',
    markHalfDayAfter: '11:00',
    autoAbsentStudentAfter: '10:00',
    autoAbsentStaffAfter: '',
    minConfidence: 0.8,
    notifyOnRosterSubmit: true,
    absentAutoAlert: true,
    notifyParentEnabled: true,
    notifyStudentEnabled: false,
    notifyStaffEnabled: false,
    rosterNotificationChannels: ['SMS', 'IN_APP'],
  },
};

async function seedSession(page) {
  const token = fakeJwt();
  await page.addInitScript(
    ({ token }) => {
      localStorage.setItem('sf.accessToken', token);
      localStorage.setItem(
        'sf.session',
        JSON.stringify({
          shopId: 'demo-school',
          tenantId: 1,
          username: 'owner',
          role: 'SHOP_OWNER',
          accessToken: token,
        }),
      );
      localStorage.setItem('sf.tenantId', 'demo-school');
      localStorage.setItem('sf.branchId', 'main');
      localStorage.setItem('sf.sessionId', '2025-26');
      localStorage.setItem('sf.userId', 'owner');
      localStorage.setItem('sf.role', 'SHOP_OWNER');
    },
    { token },
  );
}

async function mockApis(page) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    const json = (data) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data, message: null }),
      });

    if (url.includes('/api/subscription/tenants/current/entitlements')) {
      const flags = {
        FEATURE_ATTENDANCE: true,
        FEATURE_STUDENT_MASTER: true,
        FEATURE_FEE: true,
        FEATURE_EXAM: true,
        FEATURE_OFFLINE_MODE: true,
      };
      return json({ planId: 'demo', featureFlags: flags, limits: {} });
    }
    if (url.includes('/api/config/modules/attendance')) {
      return json(attendanceDoc);
    }
    if (url.includes('/api/config/ui/nav-prefs')) {
      return json({ favorites: [], recent: ['/admin/attendance/settings'] });
    }
    if (url.includes('/api/config/ui/academic-sessions')) {
      return json([{ key: '2025-26', label: '2025-26', current: true }]);
    }
    if (url.includes('/api/config/design-studio/theme')) {
      return json({
        organizationId: 'demo-school',
        branding: { schoolName: 'Demo School' },
        colors: {},
        typography: {},
      });
    }
    if (url.includes('/api/config/branches')) {
      return json([{ branchKey: 'main', name: 'Main Campus', current: true }]);
    }
    if (url.includes('/api/config/menus')) {
      return json([]);
    }
    if (url.includes('/api/config/')) {
      return json({});
    }
    if (url.includes('/api/')) {
      return json([]);
    }
    return route.continue();
  });
}

async function shot(page, name) {
  const path = join(outDir, name);
  await page.screenshot({ path, fullPage: false });
  console.log('wrote', path);
}

if (!existsSync(join(distRoot, 'index.html'))) {
  console.error('Missing build at', distRoot, '— run npm run build first');
  process.exit(1);
}

const { server, base } = await startStaticServer();
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROME || '/usr/local/bin/google-chrome',
});

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seedSession(desktop);
  await mockApis(desktop);
  await desktop.goto(`${base}/admin/attendance/settings`, { waitUntil: 'domcontentloaded' });
  await desktop.getByRole('heading', { name: 'Attendance Settings' }).waitFor({ timeout: 20000 });
  await desktop.locator('input[name="punchInTime"]').waitFor({ timeout: 10000 });
  await desktop.waitForTimeout(600);
  await shot(desktop, 'as3-desktop.png');
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await seedSession(mobile);
  await mockApis(mobile);
  await mobile.goto(`${base}/admin/attendance/settings`, { waitUntil: 'domcontentloaded' });
  await mobile.getByRole('heading', { name: 'Attendance Settings' }).waitFor({ timeout: 20000 });
  await mobile.locator('input[name="punchInTime"]').waitFor({ timeout: 10000 });
  await mobile.waitForTimeout(600);
  await shot(mobile, 'as3-mobile.png');
  await mobile.close();
} finally {
  await browser.close();
  server.close();
}
