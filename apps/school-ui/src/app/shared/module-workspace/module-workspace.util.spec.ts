import {
  findModuleWorkspaceSlotForUrl,
  isModuleWorkspaceLinkActive,
  moduleWorkspaceCrumbs,
  moduleWorkspaceHref,
  resolveModuleWorkspaceLink,
  resolveModuleWorkspaceSlot,
  visibleModuleWorkspaceSlots,
} from './module-workspace.util';
import { ModuleWorkspaceSlotDef } from './module-workspace.types';

const STUDENTS_SLOTS: ModuleWorkspaceSlotDef[] = [
  {
    id: 'overview',
    items: [], // omitted — no standalone Overview route yet (D6)
  },
  {
    id: 'list',
    items: [
      { id: 'directory', label: 'Directory', path: '/admin/student-directory' },
      { id: 'parents', label: 'Parents', path: '/admin/parents' },
    ],
  },
  {
    id: 'add',
    items: [{ id: 'admit', label: 'Add student', path: '/admin/students', queryParams: { add: '1' } }],
  },
  {
    id: 'reports',
    items: [{ id: 'id-cards', label: 'ID Cards', path: '/admin/id-cards' }],
  },
  {
    id: 'settings',
    items: [{ id: 'privacy', label: 'Student privacy', path: '/admin/privacy' }],
  },
];

describe('module workspace utils (PRE-SHELL)', () => {
  it('omits empty Overview / empty slots from the strip', () => {
    const visible = visibleModuleWorkspaceSlots(STUDENTS_SLOTS);
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'reports', 'settings']);
    expect(visible.find((s) => s.id === 'overview')).toBe(undefined);
    expect(visible[0].label).toBe('List');
    expect(visible[0].primary.path).toBe('/admin/student-directory');
  });

  it('keeps slot order Overview → List → Add → Reports → Settings', () => {
    const shuffled: ModuleWorkspaceSlotDef[] = [
      STUDENTS_SLOTS[4],
      STUDENTS_SLOTS[2],
      STUDENTS_SLOTS[3],
      STUDENTS_SLOTS[1],
    ];
    expect(visibleModuleWorkspaceSlots(shuffled).map((s) => s.id)).toEqual([
      'list',
      'add',
      'reports',
      'settings',
    ]);
  });

  it('resolves slot hint and falls back to the first visible slot', () => {
    const visible = visibleModuleWorkspaceSlots(STUDENTS_SLOTS);
    expect(resolveModuleWorkspaceSlot(visible, 'reports')?.id).toBe('reports');
    expect(resolveModuleWorkspaceSlot(visible, 'overview')?.id).toBe('list');
    expect(resolveModuleWorkspaceSlot(visible, null)?.id).toBe('list');
    expect(resolveModuleWorkspaceSlot([], 'list')).toBe(null);
  });

  it('matches deep links to the owning slot and child link', () => {
    const visible = visibleModuleWorkspaceSlots(STUDENTS_SLOTS);
    expect(findModuleWorkspaceSlotForUrl(visible, '/admin/parents')?.id).toBe('list');
    expect(findModuleWorkspaceSlotForUrl(visible, '/admin/id-cards')?.id).toBe('reports');
    // Add form (?add=1) must stay under the Add slot so secondary tabs remain active.
    expect(findModuleWorkspaceSlotForUrl(visible, '/admin/students?add=1')?.id).toBe('add');
    expect(resolveModuleWorkspaceLink(visible[0].items, '/admin/parents')?.id).toBe('parents');
    expect(
      resolveModuleWorkspaceLink(visible[1].items, '/admin/students?add=1')?.id,
    ).toBe('admit');
  });

  it('builds Module › Slot crumbs', () => {
    expect(moduleWorkspaceCrumbs('Students', 'List', '/admin/student-directory')).toEqual([
      { label: 'Students', link: '/admin/student-directory', queryParams: undefined },
      { label: 'List' },
    ]);
  });

  it('builds hrefs and active-link checks with query params', () => {
    const link = {
      id: 'admit',
      label: 'Add student',
      path: '/admin/students',
      queryParams: { add: '1' },
    };
    expect(moduleWorkspaceHref(link)).toBe('/admin/students?add=1');
    expect(isModuleWorkspaceLinkActive('/admin/students?add=1', link)).toBeTrue();
    expect(isModuleWorkspaceLinkActive('/admin/students', link)).toBeFalse();
  });
});
