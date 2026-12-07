import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildHostelWorkspaceSlots } from './hostel-workspace.slots';

describe('buildHostelWorkspaceSlots (PRE-HR+ Hst)', () => {
  const allOn = {
    isEnabled: () => true,
  };

  it('builds Hostel as the sole List item and omits empty Overview / Add / Reports / Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildHostelWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/hostel');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['hostel']);
  });

  it('omits Overview / Add / Reports / Settings (D6c / D7a / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildHostelWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('reports');
    expect(visible.map((s) => s.id)).not.toContain('settings');
  });

  it('preserves FEATURE_HOSTEL gate for the Hostel desk', () => {
    const off = visibleModuleWorkspaceSlots(
      buildHostelWorkspaceSlots({
        isEnabled: () => false,
      }),
    );
    expect(off.map((s) => s.id)).toEqual([]);

    const on = visibleModuleWorkspaceSlots(
      buildHostelWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_HOSTEL',
      }),
    );
    expect(on.map((s) => s.id)).toEqual(['list']);
    expect(on.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['hostel']);
  });
});
