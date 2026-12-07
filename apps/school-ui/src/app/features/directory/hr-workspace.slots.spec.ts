import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildHrWorkspaceSlots } from './hr-workspace.slots';

describe('buildHrWorkspaceSlots (PRE-HR)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
    hasAnyPermission: () => true,
    preset: 'small',
  };

  it('builds Staff as List primary with Payroll + App users; Add Staff + Invite; Staff access in Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildHrWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/staff-directory');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'staff',
      'payroll',
      'app-users',
    ]);
    expect(visible.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual([
      'add-staff',
      'invite-login',
    ]);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'staff-access',
    ]);
  });

  it('omits Overview / Reports (D6c / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildHrWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('reports');
  });

  it('preserves FEATURE_STAFF_MASTER + MANAGE_STAFF + admin roles for Add / Settings', () => {
    const teacher = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_STAFF_MASTER' || f === 'FEATURE_STUDENT_MASTER',
        role: 'TEACHER',
        hasAnyPermission: () => false,
        preset: 'small',
      }),
    );
    expect(teacher.map((s) => s.id)).toEqual(['list']);
    expect(teacher.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'staff',
      'app-users',
    ]);

    const adminNoPerm = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_STAFF_MASTER',
        role: 'ADMIN',
        hasAnyPermission: () => false,
        preset: 'small',
      }),
    );
    expect(adminNoPerm.map((s) => s.id)).toEqual(['list']);
    expect(adminNoPerm.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['staff']);
  });

  it('gates Payroll on FEATURE_PAYROLL + MANAGE_FINANCE', () => {
    const noFinance = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_PAYROLL' || f === 'FEATURE_STAFF_MASTER',
        role: 'ADMIN',
        hasAnyPermission: (codes) => !codes?.includes('MANAGE_FINANCE'),
        preset: 'small',
      }),
    );
    expect(noFinance.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['staff']);

    const withFinance = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_PAYROLL' || f === 'FEATURE_STAFF_MASTER',
        role: 'ADMIN',
        hasAnyPermission: (codes) => !!codes?.includes('MANAGE_FINANCE'),
        preset: 'small',
      }),
    );
    expect(withFinance.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'staff',
      'payroll',
    ]);
  });

  it('uses Faculty label for college preset', () => {
    const college = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_STAFF_MASTER',
        role: 'ADMIN',
        hasAnyPermission: () => false,
        preset: 'college',
      }),
    );
    expect(college.find((s) => s.id === 'list')?.items[0].label).toBe('Faculty');
  });

  it('omits HR slots when no staff / payroll / app-users features are on', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildHrWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
        hasAnyPermission: () => true,
        preset: 'small',
      }),
    );
    expect(visible).toEqual([]);
  });
});
