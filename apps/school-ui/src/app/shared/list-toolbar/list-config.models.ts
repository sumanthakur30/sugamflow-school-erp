/** Effective list configuration from school-settings-service `/api/config/lists/effective/{pageKey}`. */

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
  supportsExport?: boolean;
  permissions?: { export?: boolean; configure?: boolean };
  resolvedFrom?: string;
}

export const PAGE_ADMISSION_APPLICATIONS = 'admission.applications';
