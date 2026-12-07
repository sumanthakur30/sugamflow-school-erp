import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildTransportWorkspaceSlots } from './transport-workspace.slots';

describe('buildTransportWorkspaceSlots (PRE-HR+ Trn)', () => {
  const allOn = {
    isEnabled: () => true,
  };

  it('builds Transport as the sole List item and omits empty Overview / Add / Reports / Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildTransportWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/transport');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['transport']);
  });

  it('omits Overview / Add / Reports / Settings (D6c / D7a / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildTransportWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('reports');
    expect(visible.map((s) => s.id)).not.toContain('settings');
  });

  it('preserves FEATURE_TRANSPORT gate for the Transport desk', () => {
    const off = visibleModuleWorkspaceSlots(
      buildTransportWorkspaceSlots({
        isEnabled: () => false,
      }),
    );
    expect(off.map((s) => s.id)).toEqual([]);

    const on = visibleModuleWorkspaceSlots(
      buildTransportWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_TRANSPORT',
      }),
    );
    expect(on.map((s) => s.id)).toEqual(['list']);
    expect(on.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['transport']);
  });
});
