import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildAttendanceWorkspaceSlots } from './attendance-workspace.slots';

describe('buildAttendanceWorkspaceSlots (PRE-ATT)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
    canViewStaffAttendance: true,
  };

  it('builds roster as List primary and places percentage/register in Reports (D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildAttendanceWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'reports', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/attendance');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'roster',
      'staff',
      'pending',
    ]);
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'percentage',
      'register',
    ]);
  });

  it('places Attendance settings and device desks in Settings (D7a)', () => {
    const settings = visibleModuleWorkspaceSlots(buildAttendanceWorkspaceSlots(allOn)).find(
      (s) => s.id === 'settings',
    );
    expect(settings?.items.map((i) => i.id)).toEqual([
      'settings',
      'devices',
      'biometric',
      'offline',
    ]);
    expect(settings?.items.map((i) => i.path)).toContain('/admin/attendance/settings');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/devices');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/biometric');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/offline');
  });

  it('omits Overview / Add and admin Settings items for non-admin roles', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAttendanceWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_ATTENDANCE',
        role: 'TEACHER',
        canViewStaffAttendance: true,
      }),
    );
    expect(visible.map((s) => s.id)).toEqual(['list', 'reports']);
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'roster',
      'staff',
      'pending',
    ]);
  });

  it('hides staff attendance when canViewStaffAttendance is false', () => {
    const list = visibleModuleWorkspaceSlots(
      buildAttendanceWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_ATTENDANCE',
        role: 'TEACHER',
        canViewStaffAttendance: false,
      }),
    ).find((s) => s.id === 'list');
    expect(list?.items.map((i) => i.id)).toEqual(['roster', 'pending']);
  });

  it('omits Attendance slots when FEATURE_ATTENDANCE is off', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAttendanceWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
        canViewStaffAttendance: true,
      }),
    );
    expect(visible).toEqual([]);
  });

  it('keeps Offline under Settings when only FEATURE_OFFLINE_MODE is on for admins', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAttendanceWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_OFFLINE_MODE',
        role: 'ADMIN',
      }),
    );
    expect(visible.map((s) => s.id)).toEqual(['settings']);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual(['offline']);
  });
});
