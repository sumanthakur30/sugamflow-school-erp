/** List configuration models from school-settings-service `/api/config/lists/*`. */

export type ListDensity = 'COMPACT' | 'COMFORTABLE' | 'SPACIOUS';
export type ListConfigScope = 'SCHOOL' | 'CAMPUS' | 'ROLE' | 'USER' | 'SYSTEM';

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
  lockedBy?: string | null;
  kind?: string | null;
  width?: string | null;
  align?: 'left' | 'center' | 'right' | string | null;
  inheritedFrom?: string | null;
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
  viewLocked?: boolean;
  permissions?: { export?: boolean; configure?: boolean };
  resolvedFrom?: string;
  inheritanceChain?: string[];
  editScope?: ListConfigScope | string;
  editBranchId?: string | null;
  editRoleCode?: string | null;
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
    locked?: boolean;
  }>;
  sortBy?: string | null;
  sortDir?: string | null;
  pageSize?: number | null;
  density?: ListDensity | string | null;
  locked?: boolean;
}

export interface ListConfigQuery {
  scope?: ListConfigScope | string;
  branchId?: string | null;
  roleCode?: string | null;
}

export interface ListSavedView {
  id: number;
  pageKey: string;
  name: string;
  shared?: boolean;
  ownedByMe?: boolean;
  payload?: ListSavedViewPayload;
  updatedAt?: string;
}

export interface ListSavedViewPayload {
  columns?: Array<{
    key: string;
    visible?: boolean;
    sequence?: number;
    label?: string;
  }>;
  filters?: Record<string, unknown> | Array<Record<string, unknown>>;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC' | string;
  pageSize?: number;
}

export interface ListSavedViewSaveRequest {
  name: string;
  shared?: boolean;
  payload?: ListSavedViewPayload;
}

export const PAGE_ADMISSION_APPLICATIONS = 'admission.applications';
export const PAGE_STUDENTS_DIRECTORY = 'students.directory';
export const PAGE_STAFF_DIRECTORY = 'staff.directory';
export const PAGE_ADMISSION_LEADS = 'admission.leads';
export const PAGE_STUDENTS_MASTER = 'students.master';
export const PAGE_STUDENTS_PARENTS = 'students.parents';
export const PAGE_ATTENDANCE_RECORDS = 'attendance.records';
export const PAGE_EXAM_INBOX = 'exam.inbox';
export const PAGE_FEE_FINANCE = 'fee.finance';
export const PAGE_STAFF_PAYROLL = 'staff.payroll';
export const PAGE_AUDIT_CONFIG = 'audit.config';

export const LIST_PAGE_SIZES = [10, 20, 25, 50, 100, 200] as const;

export const LIST_DENSITIES: Array<{ value: ListDensity; label: string }> = [
  { value: 'COMPACT', label: 'Compact' },
  { value: 'COMFORTABLE', label: 'Comfortable' },
  { value: 'SPACIOUS', label: 'Spacious' },
];

export const LIST_EDIT_SCOPES: Array<{ value: Exclude<ListConfigScope, 'USER' | 'SYSTEM'>; label: string }> = [
  { value: 'SCHOOL', label: 'School defaults' },
  { value: 'CAMPUS', label: 'This campus' },
  { value: 'ROLE', label: 'Role defaults' },
];

export const LIST_ROLE_OPTIONS = [
  'PRINCIPAL',
  'TEACHER',
  'ACCOUNTANT',
  'RECEPTION',
  'ADMIN',
] as const;
