import { visibleModuleWorkspaceSlots } from '../../shared/module-workspace/module-workspace.util';
import { buildFinanceWorkspaceSlots } from './finance-workspace.slots';

describe('buildFinanceWorkspaceSlots (PRE-FIN)', () => {
  const allOn = {
    isEnabled: () => true,
    hasAnyPermission: () => true,
  };

  it('maps collection/dues/payments/income-expense to List and structure to Settings', () => {
    const visible = visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).toEqual(['list', 'add', 'settings']);
    expect(visible.find((s) => s.id === 'list')?.primary.path).toBe('/admin/finance-workspace');
    expect(visible.find((s) => s.id === 'list')?.primary.queryParams).toEqual({ tab: 'collection' });
    expect(visible.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'collection',
      'dues',
      'payments',
      'income-expense',
    ]);
    expect(visible.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual(['structure']);
    expect(visible.find((s) => s.id === 'add')?.items.map((i) => i.id)).toEqual(['collect-fee']);
    expect(visible.find((s) => s.id === 'add')?.items[0].queryParams).toEqual({
      tab: 'collection',
      new: '1',
    });
  });

  it('omits Overview / Reports (D6c / D8a — no summary API or finance-owned report desk)', () => {
    const visible = visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(allOn));
    expect(visible.map((s) => s.id)).not.toContain('overview');
    expect(visible.map((s) => s.id)).not.toContain('reports');
  });

  it('keeps FEATURE_FEE + MANAGE_FINANCE gates on collection/dues/payments/Add', () => {
    const feeOnlyNoManage = visibleModuleWorkspaceSlots(
      buildFinanceWorkspaceSlots({
        isEnabled: (f) => f === 'FEATURE_FEE',
        hasAnyPermission: (codes) => !codes?.length,
      }),
    );
    expect(feeOnlyNoManage.map((s) => s.id)).toEqual(['list', 'settings']);
    expect(feeOnlyNoManage.find((s) => s.id === 'list')?.items.map((i) => i.id)).toEqual([
      'income-expense',
    ]);
    expect(feeOnlyNoManage.find((s) => s.id === 'settings')?.items.map((i) => i.id)).toEqual([
      'structure',
    ]);
  });

  it('hides every slot when FEATURE_FEE is off', () => {
    const visible = visibleModuleWorkspaceSlots(
      buildFinanceWorkspaceSlots({
        isEnabled: () => false,
        hasAnyPermission: () => true,
      }),
    );
    expect(visible).toEqual([]);
  });

  it('preserves existing tab query keys for deep-links and legacy redirects', () => {
    const list = visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(allOn)).find(
      (s) => s.id === 'list',
    )!;
    expect(list.items.map((i) => i.queryParams?.['tab'])).toEqual([
      'collection',
      'dues',
      'payments',
      'income-expense',
    ]);
    const settings = visibleModuleWorkspaceSlots(buildFinanceWorkspaceSlots(allOn)).find(
      (s) => s.id === 'settings',
    )!;
    expect(settings.items[0].queryParams?.['tab']).toBe('structure');
  });
});
