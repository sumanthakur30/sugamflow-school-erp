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
  process.env.CM1_MEDIA ||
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
    id: '1',
    typeKey: 'transfer_certificate',
    title: 'Transfer Certificate',
    category: 'Exit',
    status: 'PUBLISHED',
    templateKey: 'transfer_certificate',
    numberingSeriesId: 'TC',
    createdAt: '2026-10-10T16:42:50Z',
    updatedAt: '2026-10-10T16:42:50Z',
    designerPath: '/admin/reports?template=transfer_certificate',
  },
  {
    id: '2',
    typeKey: 'bonafide',
    title: 'Bonafide Certificate',
    category: 'Academic',
    status: 'PUBLISHED',
    templateKey: 'bonafide',
    numberingSeriesId: 'BNF',
    createdAt: '2026-10-10T16:41:20Z',
    updatedAt: '2026-10-10T16:41:20Z',
    designerPath: '/admin/reports?template=bonafide',
  },
  {
    id: '3',
    typeKey: 'character_certificate',
    title: 'Character Certificate',
    category: 'Academic',
    status: 'PUBLISHED',
    templateKey: 'character_certificate',
    numberingSeriesId: 'CHR',
    createdAt: '2026-10-10T16:40:10Z',
    updatedAt: '2026-10-10T16:40:10Z',
    designerPath: '/admin/reports?template=character_certificate',
  },
  {
    id: '4',
    typeKey: 'id_card',
    title: 'ID Card',
    category: 'Identity',
    status: 'PUBLISHED',
    templateKey: 'id_card',
    numberingSeriesId: 'ID',
    createdAt: '2026-10-10T16:39:00Z',
    updatedAt: '2026-10-10T16:39:00Z',
    designerPath: '/admin/reports?template=id_card',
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
    if (url.includes('/api/reports/certificate-types')) {
      const u = new URL(url);
      const q = (u.searchParams.get('q') || '').toLowerCase();
      const status = u.searchParams.get('status') || '';
      const page = Number(u.searchParams.get('page') || '0');
      const size = Number(u.searchParams.get('size') || '10');
      let items = seeded.filter((row) => {
        if (status && row.status !== status) return false;
        if (!q) return true;
        return (
          row.title.toLowerCase().includes(q) ||
          row.typeKey.includes(q) ||
          row.category.toLowerCase().includes(q)
        );
      });
      const totalElements = items.length;
      const from = page * size;
      items = items.slice(from, from + size);
      return json({
        items,
        page,
        size,
        totalElements,
        total: totalElements,
        totalPages: Math.ceil(totalElements / size) || 0,
        hasNext: from + size < totalElements,
        featureEnabled: true,
      });
    }
    if (url.includes('/api/config/ui/nav-prefs')) {
      return json({ favorites: [], recent: ['/admin/certificate-types'] });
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
  await desktop.goto(`${base}/admin/certificate-types`, { waitUntil: 'domcontentloaded' });
  await desktop.getByRole('heading', { name: 'Certificate Types' }).waitFor({ timeout: 20000 });
  await desktop.locator('table.cert-types-table').waitFor({ timeout: 10000 });
  await desktop.waitForTimeout(700);
  await shot(desktop, 'cm1-desktop.png');
  await desktop.close();
} finally {
  await browser.close();
  server.close();
}
