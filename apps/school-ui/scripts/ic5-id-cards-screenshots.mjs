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
  process.env.IC5_MEDIA ||
  '/cursor/stores/bc-64207461-d5dd-446e-b866-2dddf62d1b62/media/id-card-module-audit';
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

const types = [
  {
    id: '4',
    typeKey: 'id_card',
    title: 'Identity Card',
    category: 'Identity',
    status: 'PUBLISHED',
    templateKey: 'id_card',
    numberingSeriesId: 'ID',
    thumbnailBase64: 'iVBORw0KGgoAAAANSUhEUgAAAKAAAABlCAIAAABFiH99AAABDUlEQVR42u3ZvRFEUBiGURUQ6kEJelGxWAFEQh1QgDF+5jL3XueZN9rQ2eCzW5RtZxmv8AgAG2ADbIANsAE2wIANsAE2wAbYABtgwAbYABtgA2yA7SLwqqwDDFiABViABViAdQY8zcsH8+gBC7AAA44LuKqbLAcYMGDAgAEDBgwYMOBnwHvsoy/B3c8BA/ZDx/sBBgw4F+ZQ2IABAwYMGHAY4H4YE50jCzBgwIABA44X2JEF2GuS1yTAgAH7swEwYMCAAQN2ZDmyAAMGDBgwYEcWYMCAAQMGrDABBgwYMOCUgAVYgAVYgAVYgAELsAALsAALsAALMGABFmABFmABFmDAAizAAizAAizAf28Dla8o/dYiH1UAAAAASUVORK5CYII=',
    createdAt: '2026-08-19T13:34:36Z',
    updatedAt: '2026-08-19T13:34:36Z',
    designerPath: '/admin/reports?template=id_card',
  },
  {
    id: '5',
    typeKey: 'identity_card_green',
    title: 'Identity Card',
    category: 'Identity',
    status: 'PUBLISHED',
    templateKey: 'identity_card_green',
    numberingSeriesId: 'ID',
    thumbnailBase64: 'iVBORw0KGgoAAAANSUhEUgAAAKAAAABlCAIAAABFiH99AAABDUlEQVR42u3ZPQ5EUBiGUTvQSOxBYjWWrbYAKqUdsAARP7nk3us8easpnSk+M0XVtZbxCo8AsAE2wAbYABtgAwzYABtgA2yADbABBmyADbABNsAG2C4Cr8o6wIAFWIAFWIAFWGfA07x8MI8esAALMOC4gMu6yXKAAQMGDBgwYMCAAQN+BrzHPvoS3P0cMGA/dLwfYMCAc2EOhQ0YMGDAgAGHAe6HMdE5sgADBgwYMOB4gR1ZgL0meU0CDBiwPxsAAwYMGDBgR5YjCzBgwIABA3ZkAQYMGDBgwAoTYMCAAQNOCViABViABViABRiwAAuwAAuwAAuwAAMWYAEWYAEWYAEGLMACLMACLMAC/Pc28j0/LsywDf0AAAAASUVORK5CYII=',
    createdAt: '2026-07-12T10:15:00Z',
    updatedAt: '2026-07-12T10:15:00Z',
    designerPath: '/admin/reports?template=identity_card_green',
  },
  {
    id: '6',
    typeKey: 'staff_id_card',
    title: 'Staff ID Card',
    category: 'Identity',
    status: 'PUBLISHED',
    templateKey: 'staff_id_card',
    numberingSeriesId: 'ID',
    thumbnailBase64: 'iVBORw0KGgoAAAANSUhEUgAAAKAAAABlCAIAAABFiH99AAABDUlEQVR42u3ZvRFEUBiGURUQ6kEJelGxWAFEQh1QgDF+5jL3XueZN9rQ2eCzW5RtZxmv8AgAG2ADbIANsAE2wIANsAE2wAbYABtgwAbYABtgA2yA7SLwqqwDDFiABViABViAdQY8zcsH8+gBC7AAA44LuKqbLAcYMGDAgAEDBgwYMOBnwHvsoy/B3c8BA/ZDx/sBBgw4F+ZQ2IABAwYMGHAY4H4YE50jCzBgwIABA44X2JEF2GuS1yTAgAH7swEwYMCAAQN2ZDmyAAMGDBgwYEcWYMCAAQMGrDABBgwYMOCUgAVYgAVYgAVYgAELsAALsAALsAALMGABFmABFmABFmDAAizAAizAAizAf28Dla8o/dYiH1UAAAAASUVORK5CYII=',
    createdAt: '2026-09-01T08:00:00Z',
    updatedAt: '2026-09-01T08:00:00Z',
    designerPath: '/admin/reports?template=staff_id_card',
  },
];

const issued = [
  {
    id: 'd1',
    studentId: 's1',
    subjectType: 'STUDENT',
    admissionNo: 'ADM-1001',
    documentType: 'ID_CARD',
    templateKey: 'id_card',
    referenceNo: 'ID-2025-26-0001',
    status: 'ISSUED',
    fileName: 'id_card.pdf',
    issuedAt: '2026-08-20T09:12:00Z',
    studentName: 'Asha Verma',
    classSection: 'Grade 8-A',
    verifyUrl: '/verify/document/tok1',
  },
  {
    id: 'd3',
    studentId: null,
    subjectType: 'STAFF',
    staffId: 'st1',
    admissionNo: 'EMP-204',
    employeeNo: 'EMP-204',
    documentType: 'ID_CARD',
    templateKey: 'staff_id_card',
    referenceNo: 'ID-2025-26-0104',
    status: 'ISSUED',
    fileName: 'staff_id_card.pdf',
    issuedAt: '2026-09-02T11:20:00Z',
    studentName: 'Anita Rao',
    staffName: 'Anita Rao',
    designation: 'Teacher',
    classSection: 'Teacher',
    verifyUrl: '/verify/document/tok-staff',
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
      permissions: ['MANAGE_INSTITUTION_SETTINGS', 'MANAGE_CERTIFICATES'],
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
    if (url.includes('/api/reports/certificate-types')) {
      const u = new URL(url);
      const q = (u.searchParams.get('q') || '').toLowerCase();
      const status = u.searchParams.get('status') || '';
      const category = u.searchParams.get('category') || '';
      const pageNo = Number(u.searchParams.get('page') || '0');
      const size = Number(u.searchParams.get('size') || '10');
      let items = types.filter((row) => {
        if (category && row.category !== category) return false;
        if (status && row.status !== status) return false;
        if (!q) return true;
        return (
          row.title.toLowerCase().includes(q) ||
          row.typeKey.includes(q) ||
          row.category.toLowerCase().includes(q)
        );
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
        featureEnabled: true,
      });
    }
    if (url.includes('/api/student/documents') && !url.includes('/pdf') && !url.includes('/revoke')) {
      const u = new URL(url);
      const type = u.searchParams.get('type') || '';
      const status = u.searchParams.get('status') || '';
      const pageNo = Number(u.searchParams.get('page') || '0');
      const size = Number(u.searchParams.get('size') || '10');
      const subjectType = u.searchParams.get('subjectType') || '';
      let items = issued.filter((row) => {
        if (type && row.documentType !== type) return false;
        if (status && row.status !== status) return false;
        if (subjectType && row.subjectType !== subjectType) return false;
        return true;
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
      return json({ favorites: [], recent: ['/admin/id-cards'] });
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
  await desktop.goto(`${base}/admin/id-cards`, { waitUntil: 'domcontentloaded' });
  await desktop.getByRole('heading', { name: 'ID Cards', exact: true }).waitFor({ timeout: 20000 });
  await desktop.locator('table.id-cards-table').waitFor({ timeout: 10000 });
  await desktop.locator('#id-cards-issued table.issued-table').waitFor({ timeout: 10000 });
  await desktop.getByRole('columnheader', { name: 'Teacher' }).waitFor({ timeout: 5000 });
  await desktop.getByRole('columnheader', { name: 'Employee' }).waitFor({ timeout: 5000 });
  // Open Teacher audience menu on first design row for IC-5 evidence.
  await desktop.locator('table.id-cards-table tbody tr').first().locator('td').nth(5).getByRole('button', { name: 'Download or View' }).click();
  await desktop.getByRole('menuitem', { name: 'Open teachers' }).waitFor({ timeout: 5000 });
  await desktop.waitForTimeout(500);
  await shot(desktop, 'ic5-desktop.png');
  await desktop.close();
} finally {
  await browser.close();
  server.close();
}
