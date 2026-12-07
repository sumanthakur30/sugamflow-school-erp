import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildAdmissionsWorkspaceSlots } from './admissions-workspace.slots';

describe('buildAdmissionsWorkspaceSlots (PRE-ADM)', () => {
  const allOn = {
    isEnabled: () => true,
    role: 'ADMIN',
  };

  it('builds Applications as List primary and omits Overview / Reports (D6c / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildAdmissionsWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/admission');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'applications',
      'enquiries',
    ]);
    const addPrimary = visible.find((s) => s.id === 'add')?.primary;
    expect(addPrimary?.path).toBe('/admin/admission');
    expect(addPrimary?.queryParams).toEqual({ new: '1' });
  });

  it('places Form Settings and Merit in Settings and deep-links list/form config (D7a)', () => {
    const settings = visibleModuleWorkspaceSlots(buildAdmissionsWorkspaceSlots(allOn)).find(
      (s) => s.id === 'settings',
    );
    expect(settings?.items.map((i) => i.id)).toEqual([
      'form-settings',
      'merit-seats',
      'list-tables',
      'form-layouts',
    ]);
    expect(settings?.items.map((i) => i.path)).toContain('/admin/admission/form-settings');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/admission/merit-seats');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/settings/list_tables');
    expect(settings?.items.map((i) => i.path)).toContain('/admin/settings/form_layouts');
  });

  it('omits Form Settings and Settings Centre deep-links for non-admin roles', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAdmissionsWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_ADMISSION',
        role: 'RECEPTION',
      }),
    );
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'merit-seats',
    ]);
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'applications',
      'enquiries',
    ]);
  });

  it('omits Admissions slots when FEATURE_ADMISSION is off', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildAdmissionsWorkspaceSlots({
        isEnabled: () => false,
        role: 'ADMIN',
      }),
    );
    expect(visible).toEqual([]);
  });
});
