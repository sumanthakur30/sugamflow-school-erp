import { Observable, of } from 'rxjs';
import { DashboardCacheService } from './dashboard-cache.service';
import {
  allowedQuickActions,
  cacheKey,
  dashboardPersona,
  exceptionGroupsForRole,
  kpiIdsForRole,
  quickActionsFor,
  resolveUnavailableSources,
  summaryPath,
  widgetLayout,
} from './dashboard-spec';

function read<T>(source: Observable<T>): T {
  let value!: T;
  source.subscribe((next) => (value = next));
  return value;
}

describe('resolveUnavailableSources (FP-0a)', () => {
  it('trusts API unavailableSources when present', () => {
    expect(
      resolveUnavailableSources({
        unavailableSources: ['students', 'fees', 'students'],
        students: null,
        fees: null,
      }),
    ).toEqual(['students', 'fees']);
  });

  it('infers from null maps when API list is empty so footer cannot claim 0', () => {
    expect(
      resolveUnavailableSources({
        unavailableSources: [],
        students: null,
        staff: { active: 1 },
        fees: null,
        admissions: { inProgress: 2 },
        leads: null,
        attendance: null,
      }),
    ).toEqual(['students', 'fees', 'leads', 'attendance']);
  });

  it('returns empty when every Owner source is present', () => {
    expect(
      resolveUnavailableSources({
        unavailableSources: [],
        students: { active: 49 },
        staff: { active: 10 },
        fees: { pendingFees: 0 },
        admissions: { inProgress: 1 },
        leads: { total: 2 },
        attendance: { presentPercent: 90 },
      }),
    ).toEqual([]);
  });
});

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

  it('keeps a four-card KPI strip for each workspace', () => {
    expect(kpiIdsForRole('SHOP_OWNER')).toEqual([
      'students',
      'attendance',
      'pendingFees',
      'admissions',
    ]);
    expect(kpiIdsForRole('PRINCIPAL')).toEqual([
      'students',
      'attendance',
      'pendingFees',
      'admissions',
    ]);
    expect(kpiIdsForRole('ACCOUNTANT')).toEqual([
      'collectedToday',
      'feeIncome',
      'pendingFees',
      'overdueFees',
    ]);
    expect(kpiIdsForRole('RECEPTION')).toEqual([
      'admissions',
      'leads',
      'students',
      'attendance',
    ]);
    expect(kpiIdsForRole('TEACHER')).toEqual(['classes', 'scopedStudents', 'slots', 'attendance']);
    expect(kpiIdsForRole('SUPER_ADMIN').length).toBe(4);
  });
});

describe('dashboard summary contract', () => {
  it('builds the cached aggregator path', () => {
    expect(summaryPath('PRINCIPAL')).toBe('/api/config/ui/dashboard/summary?role=PRINCIPAL');
    expect(summaryPath('TEACHER', true)).toContain('fresh=true');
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
    expect(noFee.map((a) => a.label)).toEqual(['Daybook report']);
    const noPermission = allowedQuickActions(actions, allowAll, () => false);
    expect(noPermission.map((a) => a.label)).toEqual(['Income & expense', 'Daybook report']);
  });

  it('gives each workspace its own list', () => {
    expect(quickActionsFor('OWNER').map((a) => a.label)).toContain('Pending attendance');
    expect(quickActionsFor('RECEPTION').map((a) => a.label)).toContain('New enquiry');
    expect(quickActionsFor('TEACHER').map((a) => a.label)).toContain('Mark attendance');
    expect(quickActionsFor('PARENT').map((a) => a.label)).toContain('Pay fees');
    expect(quickActionsFor('STUDENT').map((a) => a.label)).toContain('Timetable');
  });
});

describe('widget layout', () => {
  it('honours saved order and hidden widgets without dropping unknowns silently', () => {
    const layout = widgetLayout({
      widgetOrder: ['exceptions', 'kpis'],
      hiddenWidgets: ['attention'],
    });
    expect(layout.order[0]).toBe('exceptions');
    expect(layout.order).toContain('quickActions');
    expect(layout.hidden.has('attention')).toBe(true);
  });
});

describe('dashboard cache', () => {
  it('scopes cache keys by org/branch/session/role/user', () => {
    expect(
      cacheKey(
        { org: 'a', branch: 'main', session: '25', role: 'PRINCIPAL', user: 'u1' },
        'summary',
      ),
    ).toBe('a|main|25|PRINCIPAL|u1|summary');
  });

  it('reuses values until force refresh', () => {
    const cache = new DashboardCacheService();
    let loads = 0;
    const loader = () => {
      loads += 1;
      return of({ ok: loads });
    };
    expect(read(cache.fetch('k', loader))).toEqual({ ok: 1 });
    expect(read(cache.fetch('k', loader))).toEqual({ ok: 1 });
    expect(read(cache.fetch('k', loader, { force: true }))).toEqual({ ok: 2 });
  });
});
