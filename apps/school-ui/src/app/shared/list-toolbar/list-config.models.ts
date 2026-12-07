/** List configuration models from school-settings-service `/api/config/lists/*`. */

export type ListDensity = 'COMPACT' | 'COMFORTABLE' | 'SPACIOUS';

export interface EffectiveListColumn {
  key: string;
  label?: string;
  dataType?: string;
  sortable?: boolean;
  filterable?: boolean;
  sensitive?: boolean;
  source?: string;
  formFieldKey?: string | null;
  visible?: boolean;
  sequence?: number;
  mandatory?: boolean;
  locked?: boolean;
  kind?: string | null;
  width?: string | null;
  align?: 'left' | 'center' | 'right' | string | null;
}

export interface EffectiveListConfig {
  pageKey: string;
  title?: string;
  routePath?: string;
  featureFlag?: string;
  columns: EffectiveListColumn[];
  filters?: Array<Record<string, unknown>>;
  actions?: Array<Record<string, unknown>>;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC' | string;
  pageSize?: number;
  density?: ListDensity | string;
  supportsExport?: boolean;
  customized?: boolean;
  permissions?: { export?: boolean; configure?: boolean };
  resolvedFrom?: string;
}

export interface ListPageSummary {
  pageKey: string;
  moduleKey?: string;
  title?: string;
  routePath?: string;
  featureFlag?: string;
  defaultSortBy?: string;
  defaultSortDir?: string;
  defaultPageSize?: number;
  supportsExport?: boolean;
  active?: boolean;
}

export interface SchoolListConfigSaveRequest {
  columns: Array<{
    key: string;
    visible?: boolean;
    sequence?: number;
    label?: string;
    width?: string | null;
    align?: string | null;
  }>;
  sortBy?: string | null;
  sortDir?: string | null;
  pageSize?: number | null;
  density?: ListDensity | string | null;
}

export const PAGE_ADMISSION_APPLICATIONS = 'admission.applications';

export const LIST_PAGE_SIZES = [10, 25, 50, 100, 200] as const;

export const LIST_DENSITIES: Array<{ value: ListDensity; label: string }> = [
  { value: 'COMPACT', label: 'Compact' },
  { value: 'COMFORTABLE', label: 'Comfortable' },
  { value: 'SPACIOUS', label: 'Spacious' },
];
