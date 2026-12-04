import { Observable, of } from 'rxjs';
import { DashboardCacheService } from './dashboard-cache.service';
import {
  allowedQuickActions,
  cacheKey,
  dashboardPersona,
  exceptionGroupsForRole,
  kpiIdsForRole,
  quickActionsFor,
  sourcesForRole,
  widgetLayout,
} from './dashboard-spec';

function read<T>(source: Observable<T>): T {
  let value!: T;
  source.subscribe((next) => (value = next));
  return value;
}

describe('dashboard personas', () => {
  it('maps every role code to one of the seven workspaces', () => {
    expect(dashboardPersona('SUPER_ADMIN')).toBe('SUPER_ADMIN');
    expect(dashboardPersona('SHOP_OWNER')).toBe('OWNER');
    expect(dashboardPersona('Principal')).toBe('OWNER');
    expect(dashboardPersona('RECEPTIONIST')).toBe('RECEPTION');
    expect(dashboardPersona('ACCOUNTS')).toBe('ACCOUNTANT');
    expect(dashboardPersona('TEACHER')).toBe('TEACHER');
    expect(dashboardPersona('GUARDIAN')).toBe('PARENT');
    expect(dashboardPersona('STUDENT')).toBe('STUDENT');
    expect(dashboardPersona('LIBRARIAN')).toBe('STAFF');
  });

  it('keeps the KPI cards each role already had', () => {
    expect(kpiIdsForRole('SHOP_OWNER')).toEqual(['students', 'pendingFees', 'attendance', 'admissions']);
    expect(kpiIdsForRole('PRINCIPAL').length).toBe(8);
    expect(kpiIdsForRole('ACCOUNTANT')).toEqual([
      'feeIncome',
      'pendingFees',
      'netProfit',
      'salary',
      'students',
      'inactiveStudents',
    ]);
    expect(kpiIdsForRole('TEACHER')).toEqual(['classes', 'scopedStudents', 'slots', 'attendance']);
    expect(kpiIdsForRole('STAFF')).toEqual(['students', 'pendingFees', 'attendance', 'admissions']);
  });
});

describe('dashboard fetch plan', () => {
  it('asks the owner only for what the owner dashboard shows', () => {
    const plan = sourcesForRole('SHOP_OWNER');
    expect(plan).toContain('students');
    expect(plan).toContain('finance');
    expect(plan).toContain('admissions');
    expect(plan).toContain('attendance');
    expect(plan).not.toContain('staff');
    expect(plan).not.toContain('fees');
    expect(plan).not.toContain('issues');
    expect(plan).not.toContain('salary');
    expect(plan).not.toContain('teacherScope');
  });

  it('gives the teacher only teacher data', () => {
    const plan = sourcesForRole('TEACHER');
    expect(plan).toContain('teacherScope');
    expect(plan).toContain('accessScope');
    expect(plan).toContain('mySlots');
    expect(plan).toContain('attendance');
    expect(plan).not.toContain('finance');
    expect(plan).not.toContain('students');
    expect(plan).not.toContain('admissions');
  });

  it('needs finance for the accountant salary card', () => {
    const plan = sourcesForRole('ACCOUNTANT');
    expect(plan).toContain('salary');
    expect(plan).toContain('finance');
    expect(plan).not.toContain('staff');
  });

  it('shows leadership three exception lists and finance only fee risk', () => {
    expect(exceptionGroupsForRole('PRINCIPAL')).toEqual(['attendance', 'fees', 'documents']);
    expect(exceptionGroupsForRole('ACCOUNTANT')).toEqual(['fees']);
    expect(exceptionGroupsForRole('RECEPTION')).toEqual([]);
    expect(exceptionGroupsForRole('TEACHER')).toEqual([]);
  });
});

describe('quick actions', () => {
  const allowAll = () => true;

  it('hides actions whose module is off or whose permission is missing', () => {
    const actions = quickActionsFor('ACCOUNTANT');
    const noFee = allowedQuickActions(actions, (f) => f !== 'FEATURE_FEE', allowAll);
    expect(noFee.map((a) => a.label)).toEqual(['Reports']);
    const noPermission = allowedQuickActions(actions, allowAll, () => false);
    expect(noPermission.map((a) => a.label)).toEqual(['Income & expense', 'Reports']);
  });

  it('gives each workspace its own list', () => {
    expect(quickActionsFor('RECEPTION').map((a) => a.label)).toContain('New enquiry');
    expect(quickActionsFor('TEACHER').map((a) => a.label)).toContain('Enter marks');
    expect(quickActionsFor('PARENT').map((a) => a.label)).toContain('Fees');
    expect(quickActionsFor('STUDENT').map((a) => a.label)).not.toContain('Fees');
  });
});

describe('widget preferences', () => {
  it('ignores configs saved before widget ids existed', () => {
    const layout = widgetLayout({ widgets: ['summary', 'notices', 'quickActions'], reports: [] });
    expect(layout.hidden.size).toBe(0);
    expect(layout.order).toEqual(['kpis', 'quickActions', 'priority', 'attention', 'exceptions']);
  });

  it('applies hidden widgets and order from the saved config', () => {
    const layout = widgetLayout({
      hiddenWidgets: ['exceptions', 'bogus'],
      widgetOrder: ['quickActions', 'kpis'],
    });
    expect(layout.hidden.has('exceptions')).toBeTrue();
    expect(layout.hidden.size).toBe(1);
    expect(layout.order[0]).toBe('quickActions');
    expect(layout.order[1]).toBe('kpis');
    expect(layout.order.length).toBe(5);
  });
});

describe('dashboard cache', () => {
  const scope = { org: 'o1', branch: 'main', session: '2026-27', role: 'PRINCIPAL', user: 'amit' };

  it('reuses a result inside the window and refetches after it', () => {
    const cache = new DashboardCacheService();
    let calls = 0;
    let clock = 0;
    const load = () => {
      calls += 1;
      return of({ n: calls });
    };
    const key = cacheKey(scope, 'students');
    expect(read(cache.fetch(key, load, { now: () => clock }))?.n).toBe(1);
    clock = 30_000;
    expect(read(cache.fetch(key, load, { now: () => clock }))?.n).toBe(1);
    clock = 60_000;
    expect(read(cache.fetch(key, load, { now: () => clock }))?.n).toBe(2);
    expect(calls).toBe(2);
  });

  it('keeps campuses, sessions, roles and users apart', () => {
    const cache = new DashboardCacheService();
    const keys = [
      cacheKey(scope, 'students'),
      cacheKey({ ...scope, branch: 'north' }, 'students'),
      cacheKey({ ...scope, session: '2027-28' }, 'students'),
      cacheKey({ ...scope, role: 'TEACHER' }, 'students'),
      cacheKey({ ...scope, user: 'sita' }, 'students'),
      cacheKey({ ...scope, org: 'o2' }, 'students'),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    let calls = 0;
    for (const key of keys) {
      read(cache.fetch(key, () => of({ calls: ++calls })));
    }
    expect(calls).toBe(keys.length);
  });

  it('never caches a failed load, and Refresh bypasses the cache', () => {
    const cache = new DashboardCacheService();
    const key = cacheKey(scope, 'finance');
    let calls = 0;
    read(cache.fetch(key, () => (calls++, of(null))));
    read(cache.fetch(key, () => (calls++, of({ ok: true }))));
    expect(calls).toBe(2);
    read(cache.fetch(key, () => (calls++, of({ ok: true }))));
    expect(calls).toBe(2);
    read(cache.fetch(key, () => (calls++, of({ ok: true })), { force: true }));
    expect(calls).toBe(3);
  });
});
