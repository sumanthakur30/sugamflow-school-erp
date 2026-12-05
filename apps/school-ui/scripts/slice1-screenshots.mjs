import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const outDir =
  process.env.SLICE1_MEDIA ||
  'C:/Users/Suman Kumar Thakur/AppData/Local/Cursor/AgentStores/cursor_agent_stores/bc-64207461-d5dd-446e-b866-2dddf62d1b62/files/media/spa90-slice1';
mkdirSync(outDir, { recursive: true });

const base = process.env.SLICE1_BASE || 'http://127.0.0.1:4310';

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
      localStorage.setItem(
        'sfu.nav.demo-school.owner',
        JSON.stringify({
          favorites: ['/admin/fee', '/admin/students'],
          recent: ['/admin/attendance', '/admin/admission'],
        }),
      );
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
      const flags = {};
      for (const key of [
        'FEATURE_STUDENT_MASTER',
        'FEATURE_ADMISSION',
        'FEATURE_FEE',
        'FEATURE_ATTENDANCE',
        'FEATURE_EXAM',
        'FEATURE_PAYROLL',
        'FEATURE_TRANSPORT',
        'FEATURE_HOSTEL',
        'FEATURE_LIBRARY',
        'FEATURE_LMS',
        'FEATURE_PARENT_APP',
        'FEATURE_TEACHER_APP',
        'FEATURE_INVENTORY',
        'FEATURE_WEBSITE',
        'FEATURE_REPORT_BUILDER',
      ]) {
        flags[key] = true;
      }
      return json({ planId: 'demo', featureFlags: flags, limits: {} });
    }
    if (url.includes('/api/config/ui/nav-prefs')) {
      return json({ favorites: ['/admin/fee', '/admin/students'], recent: ['/admin/attendance', '/admin/admission'] });
    }
    if (url.includes('/api/config/ui/academic-sessions')) {
      return json([
        { key: '2024-25', label: '2024-25', current: false },
        { key: '2025-26', label: '2025-26', current: true },
      ]);
    }
    if (url.includes('/api/student/lifecycle/sessions')) {
      return json([
        { definitionKey: '2024-25', payload: { name: '2024-25', current: false } },
        { definitionKey: '2025-26', payload: { name: '2025-26', current: true } },
      ]);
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
    if (url.includes('/api/config/portals/')) {
      return json({
        featureEnabled: true,
        title: 'Parent',
        subtitle: 'Demo',
        nav: [
          { id: 'home', label: 'Home', route: '/parent' },
          { id: 'study', label: 'Study', route: '/parent/study' },
          { id: 'gallery', label: 'Gallery', route: '/parent/gallery' },
          { id: 'siblings', label: 'Siblings', route: '/parent/siblings' },
        ],
      });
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
  const path = `${outDir}/${name}`;
  await page.screenshot({ path, fullPage: false });
  console.log('wrote', path);
}

const browser = await chromium.launch({ headless: true });
try {
  const login = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await shot(login, 'login-desktop.png');
  await login.close();

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seedSession(desktop);
  await mockApis(desktop);
  await desktop.goto(`${base}/admin/dashboard`, { waitUntil: 'domcontentloaded' });
  await desktop.locator('.sidebar-nav, .context-menu-toggle').first().waitFor({ timeout: 20000 });
  await desktop.waitForTimeout(800);
  await shot(desktop, 'shell-15group-desktop.png');

  await desktop.locator('.context-menu-toggle').click();
  await desktop.waitForTimeout(400);
  await shot(desktop, 'shell-collapsed-rail.png');
  await desktop.locator('.context-menu-toggle').click();

  await desktop.keyboard.press('Control+K');
  await desktop.locator('sf-command-palette, .palette, [role="dialog"]').first().waitFor({ timeout: 5000 }).catch(() => {});
  await desktop.waitForTimeout(400);
  await shot(desktop, 'command-palette-ctrlk.png');
  await desktop.keyboard.press('Escape');

  await desktop.locator('.user-chip').click();
  await desktop.waitForTimeout(300);
  await shot(desktop, 'workspace-switcher.png');
  await desktop.keyboard.press('Escape');
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await seedSession(mobile);
  await mockApis(mobile);
  await mobile.goto(`${base}/admin/dashboard`, { waitUntil: 'domcontentloaded' });
  await mobile.locator('.context-menu-toggle').waitFor({ timeout: 20000 });
  await mobile.waitForTimeout(800);
  await shot(mobile, 'mobile-drawer-closed.png');
  await mobile.locator('.context-menu-toggle').click();
  await mobile.waitForTimeout(400);
  await shot(mobile, 'mobile-drawer-open.png');
  await mobile.close();

  const portal = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seedSession(portal);
  await mockApis(portal);
  await portal.goto(`${base}/parent`, { waitUntil: 'domcontentloaded' });
  await portal.waitForTimeout(1200);
  await shot(portal, 'parent-portal-nav.png');
  await portal.close();
} finally {
  await browser.close();
}
