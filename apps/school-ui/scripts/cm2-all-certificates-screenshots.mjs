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
  process.env.CM2_MEDIA ||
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

const seeded = [
  {
    id: 'doc-1',
    studentId: 'stu-1',
    admissionNo: 'ADM-100',
    documentType: 'BONAFIDE',
    templateKey: 'bonafide',
    referenceNo: 'BONAFIDE-20261110100000-A1B2C3',
    status: 'ISSUED',
    fileName: 'bonafide.pdf',
    issuedAt: '2026-11-10T10:00:00Z',
    studentName: 'Riya Sharma',
    classSection: 'Grade 9 - A',
    verifyUrl: 'https://example.test/verify/token-riya',
  },
  {
    id: 'doc-2',
    studentId: 'stu-2',
    admissionNo: 'ADM-200',
    documentType: 'ID_CARD',
    templateKey: 'id_card',
    referenceNo: 'ID-CARD-20261201080000-D4E5F6',
    status: 'ISSUED',
    fileName: 'id_card.pdf',
    issuedAt: '2026-12-01T08:00:00Z',
    studentName: 'Aman Verma',
    classSection: 'Grade 5 - B',
    verifyUrl: 'https://example.test/verify/token-aman',
  },
  {
    id: 'doc-3',
    studentId: 'stu-1',
    admissionNo: 'ADM-100',
    documentType: 'CHARACTER_CERTIFICATE',
    templateKey: 'character_certificate',
    referenceNo: 'CHARACTER-20261001120000-G7H8I9',
    status: 'REVOKED',
    fileName: 'character.pdf',
    issuedAt: '2026-10-01T12:00:00Z',
    revokedAt: '2026-10-15T09:00:00Z',
    studentName: 'Riya Sharma',
    classSection: 'Grade 9 - A',
    verifyUrl: 'https://example.test/verify/token-char',
  },
];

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
          FEATURE_ATTENDANCE: true,
        },
        limits: {},
      });
    }
    if (url.includes('/api/student/documents') && !url.includes('/pdf') && !url.includes('/revoke')) {
      const u = new URL(url);
      const q = (u.searchParams.get('q') || '').toLowerCase();
      const status = u.searchParams.get('status') || '';
      const type = u.searchParams.get('type') || '';
      const admission = (u.searchParams.get('admission') || '').toLowerCase();
      const classSection = (u.searchParams.get('classSection') || '').toLowerCase();
      const pageNo = Number(u.searchParams.get('page') || '0');
      const size = Number(u.searchParams.get('size') || '20');
      let items = seeded.filter((row) => {
        if (status && row.status !== status) return false;
        if (type && row.documentType !== type) return false;
        if (admission && !(row.admissionNo || '').toLowerCase().includes(admission)) return false;
        if (classSection && !(row.classSection || '').toLowerCase().includes(classSection)) return false;
        if (!q) return true;
        const hay = `${row.studentName} ${row.admissionNo} ${row.referenceNo} ${row.documentType}`.toLowerCase();
        return hay.includes(q);
      });
      const totalElements = items.length;
      const from = pageNo * size;
      items = items.slice(from, from + size);
      return json({
        items,
        page: pageNo,
        size,
        totalElements,
        total: totalElements,
        totalPages: Math.ceil(totalElements / size) || 0,
        hasNext: from + size < totalElements,
      });
    }
    if (url.includes('/api/config/ui/nav-prefs')) {
      return json({ favorites: [], recent: ['/admin/certificates'] });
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
  await desktop.goto(`${base}/admin/certificates`, { waitUntil: 'domcontentloaded' });
  await desktop.getByRole('heading', { name: 'All Certificates' }).waitFor({ timeout: 20000 });
  await desktop.locator('table.cert-register-table').waitFor({ timeout: 10000 });
  await desktop.waitForTimeout(700);
  await shot(desktop, 'cm2-desktop.png');
  await desktop.close();
} finally {
  await browser.close();
  server.close();
}
