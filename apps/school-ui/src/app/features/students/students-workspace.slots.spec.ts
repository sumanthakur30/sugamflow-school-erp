import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildStudentsWorkspaceSlots } from './students-workspace.slots';

describe('buildStudentsWorkspaceSlots (PRE-STU)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
  };

  it('builds Overview from directory summary surface (D6a) and Directory as List primary (D4a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildStudentsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual([
      'overview',
      'list',
      'add',
      'reports',
      'settings',
    ]);
    const overviewPrimary = visible.find((s) => s.id === 'overview')?.primary;
    expect(overviewPrimary?.path).toBe('/admin/student-directory');
    expect(overviewPrimary?.queryParams).toEqual({ slot: 'overview' });
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/student-directory');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'directory',
      'parents',
      'wellness',
      'gate-pass',
      'leave',
    ]);
  });

  it('deep-links Add to /admin/students?add=1 (must keep module workspace chrome)', () => {
    const add = visibleModuleWorkspaceSlots(buildStudentsWorkspaceSlots(allOn)).find(
      (s) => s.id === 'add',
    );
    expect(add?.primary.path).toBe('/admin/students');
    expect(add?.primary.queryParams).toEqual({ add: '1' });
    expect(add?.items.map((i) => i.id)).toContain('import');
    expect(add?.items.find((i) => i.id === 'import')?.path).toBe('/admin/import');
  });

  it('omits gated Report / Settings / Import items for non-admin roles', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildStudentsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_STUDENT_MASTER' || f === 'FEATURE_ACADEMIC_LIFECYCLE',
        role: 'TEACHER',
      }),
    );
    expect(visible.find((s) => s.id === 'reports')?.items.map((i) => i.id)).toEqual([
      'class-gender',
      'promotion',
    ]);
    expect(visible.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual(['admit']);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'udise-columns',
    ]);
  });

  it('omits Students slots when FEATURE_STUDENT_MASTER is off', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildStudentsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_ACADEMIC_LIFECYCLE',
        role: 'ADMIN',
      }),
    );
    expect(visible.map((s) => s.id)).toEqual(['reports']);
    expect(visible[0].items.map((i) => i.id)).toEqual(['promotion']);
  });

  it('deep-links Settings Centre list/form editors (D7a)', () => {
    const settings = visibleModuleWorkspaceSlots(buildStudentsWorkspaceSlots(allOn)).find(
      (s) => s.id === 'settings',
    );
    expect(settings?.items.map((i) => i.path)).toContain('/admin/settings/list_tables');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/settings/form_layouts');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/privacy');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/udise-export');
  });
});
