import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildInventoryWorkspaceSlots } from './inventory-workspace.slots';

describe('buildInventoryWorkspaceSlots (PRE-HR+ Inv)', () => {
  const allOn = {
    isEnabled: () => true,
  };

  it('builds Inventory + Add-ons in List and Ops Depth in Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildInventoryWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/inventory');
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'inventory',
      'addons',
    ]);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'ops-depth',
    ]);
  });

  it('omits empty Overview / Add / Reports (D6c / D8a)', () => {
    const visible = visibleModuleWorkspaceSlots(buildInventoryWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('add');
    expect(visible.map((s) => s.id)).not.toContain('reports');
  });

  it('preserves FEATURE_INVENTORY and FEATURE_OPS_DEPTH gates; Add-ons stays ungated', () => {
    const off = visibleModuleWorkspaceSlots(
      buildInventoryWorkspaceSlots({
        isEnabled: () => false,
      }),
    );
    expect(off.map((s) => s.id)).toEqual(['list']);
    expect(off.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['addons']);

    const inventoryOnly = visibleModuleWorkspaceSlots(
      buildInventoryWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_INVENTORY',
      }),
    );
    expect(inventoryOnly.map((s) => s.id)).toEqual(['list']);
    expect(inventoryOnly.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'inventory',
      'addons',
    ]);

    const opsOnly = visibleModuleWorkspaceSlots(
      buildInventoryWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_OPS_DEPTH',
      }),
    );
    expect(opsOnly.map((s) => s.id)).toEqual(['list', 'settings']);
    expect(opsOnly.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual(['addons']);
    expect(opsOnly.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'ops-depth',
    ]);
  });
});
