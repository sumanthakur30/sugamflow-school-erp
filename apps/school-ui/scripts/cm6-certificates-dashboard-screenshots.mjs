import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, createReadStream, existsSync, statSync, copyFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distCandidates = [
  join(__dirname, '../dist/school-ui/browser'),
  join(__dirname, '../dist/school-ui'),
];
const distRoot = distCandidates.find((p) => existsSync(join(p, 'index.html')));
const outDir =
  process.env.CM6_MEDIA ||
  '/cursor/stores/bc-64207461-d5dd-446e-b866-2dddf62d1b62/media/certificate-module-audit';
const artifactDir = '/opt/cursor/artifacts';
mkdirSync(outDir, { recursive: true });
mkdirSync(artifactDir, { recursive: true });

const mime = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

const dashboard = {
  issuedTotal: 12,
  revokedTotal: 3,
  expiringCount: 2,
  issuedByType: [
    { documentType: 'BONAFIDE', count: 7 },
    { documentType: 'ID_CARD', count: 4 },
    { documentType: 'TRANSFER_CERTIFICATE', count: 1 },
  ],
  expiring: [
    {
      id: 'exp-1',
      documentType: 'ID_CARD',
      admissionNo: 'ADM-200',
      studentName: 'Aman Verma',
      referenceNo: 'ID-2025-26-0004',
      expiresAt: '2026-12-20',
      daysToExpiry: 15,
    },
    {
      id: 'exp-2',
      documentType: 'BONAFIDE',
      admissionNo: 'ADM-100',
      studentName: 'Riya Sharma',
      referenceNo: 'BNF-2025-26-0007',
      expiresAt: '2026-12-12',
      daysToExpiry: 7,
    },
  ],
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
      permissions: ['MANAGE_CERTIFICATES', 'MANAGE_INSTITUTION_SETTINGS'],
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString('base64url');
  return `${header}.${payload}.x`;
}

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
      return json({
        planId: 'demo',
        featureFlags: {
          FEATURE_REPORT_BUILDER: true,
          FEATURE_STUDENT_MASTER: true,
        },
        limits: {},
      });
    }
    if (url.includes('/api/student/documents/dashboard')) {
      return json(dashboard);
    }
    if (url.includes('/api/config/ui/nav-prefs')) {
      return json({ favorites: [], recent: ['/admin/certificates/dashboard'] });
    }
    if (url.includes('/api/config/ui/academic-sessions')) {
      return json([{ key: '2025-26', label: '2025-26', current: true }]);
    }
    if (url.includes('/api/config/design-studio/theme')) {
      return json({
        organizationId: 'demo-school',
        branding: { schoolName: "SOWER'S EDUCATIONAL COMPLEX" },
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
  copyFileSync(path, join(artifactDir, name));
  console.log('wrote', path);
}

if (!distRoot) {
  console.error('Missing build — run npm run build first');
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
  await desktop.goto(`${base}/admin/certificates/dashboard`, { waitUntil: 'domcontentloaded' });
  await desktop.getByRole('heading', { name: 'Certificates' }).waitFor({ timeout: 20000 });
  await desktop.locator('.stat-value').first().waitFor({ timeout: 10000 });
  await desktop.waitForTimeout(700);
  await shot(desktop, 'cm6-desktop.png');
  await desktop.close();
} finally {
  await browser.close();
  server.close();
}
