import { EffectiveListConfig } from './list-config.models';
import {
  isListActionVisible,
  isListFilterVisible,
  mergeCatalogColumnsWithEffective,
  resolveFilterDefault,
  resolveListToolbarDefaults,
} from './list-config-consumer.util';

describe('list-config-consumer.util', () => {
  const catalog = [
    { key: 'fullName', label: 'Name', visible: true, sortable: true },
    { key: 'status', label: 'Status', visible: true, sortable: true },
    { key: 'mobile', label: 'Mobile', visible: true },
    { key: 'hiddenBoot', label: 'Hidden', visible: false },
  ];

  it('falls back to visible catalog columns without effective config', () => {
    expect(mergeCatalogColumnsWithEffective(catalog, null).map((c) => c.key)).toEqual([
      'fullName',
      'status',
      'mobile',
    ]);
  });

  it('applies effective visibility, order, and labels', () => {
    const effective: EffectiveListConfig = {
      pageKey: 'students.directory',
      columns: [
        { key: 'mobile', label: 'Phone', visible: true, sequence: 10 },
        { key: 'fullName', label: 'Student', visible: true, sequence: 20, sortable: true },
        { key: 'status', visible: false, sequence: 30 },
      ],
    };
    const cols = mergeCatalogColumnsWithEffective(catalog, effective);
    expect(cols.map((c) => c.key)).toEqual(['mobile', 'fullName']);
    expect(cols[0].label).toBe('Phone');
    expect(cols[1].label).toBe('Student');
  });

  it('keeps mandatory columns even when marked not visible', () => {
    const effective: EffectiveListConfig = {
      pageKey: 'students.directory',
      columns: [
        { key: 'fullName', visible: false, mandatory: true, sequence: 10 },
        { key: 'status', visible: true, sequence: 20 },
        { key: 'mobile', visible: false, sequence: 30 },
      ],
    };
    expect(mergeCatalogColumnsWithEffective(catalog, effective).map((c) => c.key)).toEqual([
      'fullName',
      'status',
    ]);
  });

  it('keeps catalog-only keys as forward-compat when absent from registry', () => {
    const effective: EffectiveListConfig = {
      pageKey: 'students.directory',
      columns: [{ key: 'fullName', visible: true, sequence: 10 }],
    };
    expect(mergeCatalogColumnsWithEffective(catalog, effective).map((c) => c.key)).toEqual([
      'fullName',
      'status',
      'mobile',
    ]);
  });

  it('resolves toolbar defaults and filter/action visibility', () => {
    const effective: EffectiveListConfig = {
      pageKey: 'staff.directory',
      columns: [],
      sortBy: 'fullName',
      sortDir: 'ASC',
      pageSize: 25,
      filters: [{ key: 'status', visible: false, default: 'ACTIVE' }],
      actions: [{ key: 'export', visible: false }, { key: 'edit', visible: true }],
    };
    expect(resolveListToolbarDefaults(effective, { sortBy: 'updatedAt', sortDir: 'DESC', pageSize: 50 })).toEqual({
      sortBy: 'fullName',
      sortDir: 'ASC',
      pageSize: 25,
    });
    expect(isListFilterVisible(effective, 'status')).toBe(false);
    expect(resolveFilterDefault(effective, 'status')).toBe('ACTIVE');
    expect(isListActionVisible(effective, 'export')).toBe(false);
    expect(isListActionVisible(effective, 'edit')).toBe(true);
    expect(isListActionVisible(null, 'edit')).toBe(true);
  });
});
