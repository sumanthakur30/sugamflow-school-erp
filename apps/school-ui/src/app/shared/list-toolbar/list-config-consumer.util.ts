import { EffectiveListConfig } from './list-config.models';

/** Catalog / bootstrap column shape used by directory desks. */
export interface CatalogListColumn {
  key: string;
  label: string;
  visible?: boolean;
  sortable?: boolean;
}

export interface ListToolbarDefaults {
  sortBy: string;
  sortDir: 'ASC' | 'DESC';
  pageSize: number;
}

/**
 * Merge domain bootstrap columns with effective list-config (Phase 6).
 * Effective visibility/order/labels win; unknown catalog keys stay as forward-compat.
 */
export function mergeCatalogColumnsWithEffective(
  catalog: CatalogListColumn[],
  effective: EffectiveListConfig | null | undefined,
): CatalogListColumn[] {
  const base = (catalog || []).filter((c) => !!c?.key);
  if (!effective?.columns?.length) {
    return base.filter((c) => c.visible !== false).map((c) => ({ ...c, visible: true }));
  }

  const byKey = new Map(base.map((c) => [c.key, c]));
  const ordered = [...effective.columns].sort(
    (a, b) => (a.sequence ?? 0) - (b.sequence ?? 0),
  );
  const registryKeys = new Set(ordered.map((c) => c.key).filter(Boolean));
  const out: CatalogListColumn[] = [];
  const seen = new Set<string>();

  for (const col of ordered) {
    if (!col?.key || seen.has(col.key)) continue;
    if (!col.mandatory && col.visible === false) continue;
    const catalogCol = byKey.get(col.key);
    out.push({
      key: col.key,
      label: String(col.label || catalogCol?.label || col.key),
      visible: true,
      sortable: col.sortable === true || catalogCol?.sortable === true,
    });
    seen.add(col.key);
  }

  for (const col of base) {
    if (seen.has(col.key) || registryKeys.has(col.key) || col.visible === false) {
      continue;
    }
    out.push({ ...col, visible: true });
    seen.add(col.key);
  }

  return out;
}

/** Apply sort / pageSize from effective config (once per caller via force). */
export function resolveListToolbarDefaults(
  effective: EffectiveListConfig | null | undefined,
  fallback: ListToolbarDefaults,
): ListToolbarDefaults {
  if (!effective) {
    return { ...fallback };
  }
  const sortBy = effective.sortBy ? String(effective.sortBy) : fallback.sortBy;
  const rawDir = String(effective.sortDir || '').toUpperCase();
  const sortDir: 'ASC' | 'DESC' =
    rawDir === 'ASC' || rawDir === 'DESC' ? rawDir : fallback.sortDir;
  const pageSize =
    effective.pageSize && effective.pageSize > 0
      ? effective.pageSize
      : fallback.pageSize;
  return { sortBy, sortDir, pageSize };
}

/** Filter visibility from effective.filters (missing entry → visible). */
export function isListFilterVisible(
  effective: EffectiveListConfig | null | undefined,
  filterKey: string,
): boolean {
  const key = String(filterKey || '')
    .trim()
    .toLowerCase();
  if (!key) return true;
  const filters = effective?.filters;
  if (!Array.isArray(filters) || !filters.length) return true;
  const row = filters.find(
    (f) => String((f as { key?: unknown })?.key || '').toLowerCase() === key,
  );
  if (!row) return true;
  return (row as { visible?: unknown }).visible !== false;
}

/** Action visibility from effective.actions (missing entry → visible). */
export function isListActionVisible(
  effective: EffectiveListConfig | null | undefined,
  actionKey: string,
): boolean {
  const key = String(actionKey || '')
    .trim()
    .toLowerCase();
  if (!key) return true;
  const actions = effective?.actions;
  if (!Array.isArray(actions) || !actions.length) return true;
  const row = actions.find(
    (a) => String((a as { key?: unknown })?.key || '').toLowerCase() === key,
  );
  if (!row) return true;
  return (row as { visible?: unknown }).visible !== false;
}

export function resolveFilterDefault(
  effective: EffectiveListConfig | null | undefined,
  filterKey: string,
): string {
  const key = String(filterKey || '')
    .trim()
    .toLowerCase();
  const filters = effective?.filters;
  if (!Array.isArray(filters)) return '';
  const row = filters.find(
    (f) => String((f as { key?: unknown })?.key || '').toLowerCase() === key,
  ) as { default?: unknown } | undefined;
  const raw = row?.default;
  return raw == null ? '' : String(raw).trim();
}

/**
 * D7 export ≠ hide: build export columns from the registry allow-list, ignoring UI
 * `visible`. Sensitive columns require {@code includeSensitive}.
 */
export function resolveExportColumnDefs(
  columns:
    | Array<{
        key?: string;
        label?: string;
        sensitive?: boolean;
        visible?: boolean;
        sequence?: number;
      }>
    | null
    | undefined,
  opts: { includeSensitive?: boolean } = {},
): Array<{ key: string; label: string }> {
  const includeSensitive = opts.includeSensitive !== false;
  return [...(columns || [])]
    .filter((c) => !!c?.key)
    .filter((c) => includeSensitive || c.sensitive !== true)
    .sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0))
    .map((c) => ({
      key: String(c.key),
      label: String(c.label || c.key),
    }));
}
