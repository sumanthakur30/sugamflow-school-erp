import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildLibraryWorkspaceSlots } from './library-workspace.slots';

describe('buildLibraryWorkspaceSlots (PRE-HR+ Lib)', () => {
  const allOn = {
    isEnabled: () => true,
  };

  it('builds Library as the sole List item and omits empty Overview / Add / Reports / Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildLibraryWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/library');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['library']);
  });

  it('omits Overview / Add / Reports / Settings (D6c / D7a / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildLibraryWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('reports');
    expect(visible.map((s) => s.id)).not.toContain('settings');
  });

  it('preserves FEATURE_LIBRARY gate for the Library desk', () => {
    const off = visibleModuleWorkspaceSlots(
      buildLibraryWorkspaceSlots({
        isEnabled: () => false,
      }),
    );
    expect(off.map((s) => s.id)).toEqual([]);

    const on = visibleModuleWorkspaceSlots(
      buildLibraryWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_LIBRARY',
      }),
    );
    expect(on.map((s) => s.id)).toEqual(['list']);
    expect(on.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['library']);
  });
});
