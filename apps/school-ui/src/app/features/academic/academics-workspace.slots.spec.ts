import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildAcademicsWorkspaceSlots } from './academics-workspace.slots';

describe('buildAcademicsWorkspaceSlots (PRE-ACAD)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
    permissions: ['MANAGE_ACADEMIC_STRUCTURE'],
    preset: 'college',
  };

  it('builds CSR desk as List primary with Timetable/Calendar siblings', () => {
    const visible = visibleModuleWorkspaceSlots(buildAcademicsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/academic');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'structure',
      'timetable',
      'calendar',
      'college',
      'lms',
      'classroom',
      'online-classes',
    ]);
  });

  it('omits Overview / Add / Reports / Settings (D6c / D7a / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildAcademicsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('reports');
    expect(visible.map((s) => s.id)).not.toContain('settings');
  });

  it('keeps Academic Structure for MANAGE_ACADEMIC_STRUCTURE without config-admin role', () => {
    const list = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => false,
        role: 'TEACHER',
        permissions: ['MANAGE_ACADEMIC_STRUCTURE'],
        preset: 'small',
      }),
    ).find((s) => s.id === 'list');
    expect(list?.items.map((i) => i.id)).toEqual(['structure', 'calendar', 'online-classes']);
    expect(list?.primary.path).toBe('/admin/academic');
  });

  it('hides Academic Structure without role or MANAGE_ACADEMIC_STRUCTURE', () => {
    const list = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => false,
        role: 'TEACHER',
        permissions: [],
        preset: 'small',
      }),
    ).find((s) => s.id === 'list');
    expect(list?.items.map((i) => i.id)).toEqual(['calendar', 'online-classes']);
    expect(list?.items.map((i) => i.path)).not.toContain('/admin/academic');
  });

  it('hides LMS / Classroom when FEATURE_LMS is off', () => {
    const list = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
        permissions: [],
        preset: 'small',
      }),
    ).find((s) => s.id === 'list');
    expect(list?.items.map((i) => i.id)).toEqual(['structure', 'timetable', 'calendar', 'online-classes']);
  });

  it('shows College only for college preset', () => {
    const school = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => true,
        role: 'ADMIN',
        permissions: [],
        preset: 'small',
      }),
    ).find((s) => s.id === 'list');
    expect(school?.items.map((i) => i.id)).not.toContain('college');

    const college = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => true,
        role: 'ADMIN',
        permissions: [],
        preset: 'college',
      }),
    ).find((s) => s.id === 'list');
    expect(college?.items.map((i) => i.id)).toContain('college');
  });

  it('omits all Academics slots when no desk is reachable', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAcademicsWorkspaceSlots({
        isEnabled: () => false,
        role: 'PARENT',
        permissions: [],
        preset: 'small',
      }),
    );
    expect(visible).toEqual([]);
  });
});
