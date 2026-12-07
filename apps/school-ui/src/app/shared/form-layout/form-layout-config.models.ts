/** Form Layout Configuration — DTOs (Phase 2–4). */

export interface EffectiveFormTab {
  key: string;
  label?: string;
  hint?: string | null;
  sectionIds?: string[];
  visible?: boolean;
  sequence?: number;
  mandatory?: boolean;
  locked?: boolean;
  lockedBy?: string | null;
  inheritedFrom?: string | null;
  payload?: Record<string, unknown>;
}

export interface EffectiveFormLayout {
  formKey: string;
  title?: string;
  routePath?: string;
  featureFlag?: string;
  layoutMode?: string;
  source?: string;
  definitionFormKey?: string;
  tabs: EffectiveFormTab[];
  hostChrome?: string[];
  permissions?: { configure?: boolean };
  resolvedFrom?: string;
  customized?: boolean;
  viewLocked?: boolean;
  inheritanceChain?: string[];
  editScope?: string;
  editBranchId?: string | null;
  editRoleCode?: string | null;
}

export interface FormLayoutSummary {
  formKey: string;
  moduleKey?: string;
  routePath?: string;
  title?: string;
  featureFlag?: string;
  defaultLayoutMode?: string;
  source?: string;
  definitionFormKey?: string;
  active?: boolean;
}

export interface SchoolFormLayoutSaveRequest {
  tabs?: Array<{
    key: string;
    visible?: boolean;
    sequence?: number;
    label?: string;
    hint?: string;
    locked?: boolean;
  }>;
  layoutMode?: string;
  locked?: boolean;
}

export type FormLayoutConfigScope = 'SYSTEM' | 'SCHOOL' | 'CAMPUS' | 'ROLE' | 'USER';

export interface FormLayoutConfigQuery {
  scope?: Exclude<FormLayoutConfigScope, 'USER' | 'SYSTEM'>;
  branchId?: string | null;
  roleCode?: string | null;
}

export type FormLayoutModeOption = 'SINGLE' | 'TABS' | 'WIZARD_STEPS';

export const FORM_LAYOUT_MODES: { value: FormLayoutModeOption; label: string }[] = [
  { value: 'TABS', label: 'Tabs' },
  { value: 'WIZARD_STEPS', label: 'Wizard steps' },
  { value: 'SINGLE', label: 'Single scroll' },
];

export const FORM_EDIT_SCOPES: Array<{
  value: Exclude<FormLayoutConfigScope, 'USER' | 'SYSTEM'>;
  label: string;
}> = [
  { value: 'SCHOOL', label: 'School defaults' },
  { value: 'CAMPUS', label: 'This campus' },
  { value: 'ROLE', label: 'Role defaults' },
];

export const FORM_ROLE_OPTIONS = [
  'PRINCIPAL',
  'TEACHER',
  'ACCOUNTANT',
  'RECEPTION',
  'ADMIN',
] as const;

export const FORM_STUDENTS_ADMIT = 'students.admit';
export const FORM_ADMISSION_APPLICATION = 'admission_form';

/** System default tabs for Student Admission (matches registry seed / WIZARD_STEPS). */
export const DEFAULT_ADMIT_LAYOUT_TABS: EffectiveFormTab[] = [
  {
    key: 'student',
    label: 'Student',
    hint: 'Personal and class details',
    sequence: 1,
    visible: true,
    mandatory: true,
    sectionIds: ['personal', 'custom', 'academic'],
  },
  {
    key: 'family_address',
    label: 'Family & address',
    hint: 'Parents, guardian and address',
    sequence: 2,
    visible: true,
    mandatory: true,
    sectionIds: ['family', 'address'],
  },
  {
    key: 'documents_fees',
    label: 'Documents & fees',
    hint: 'Extras, documents, fees and transport',
    sequence: 3,
    visible: true,
    mandatory: true,
    sectionIds: ['additional', 'fees'],
  },
];

/** System default tabs for Admission Application (matches V13 registry seed). */
export const DEFAULT_ADMISSION_LAYOUT_TABS: EffectiveFormTab[] = [
  {
    key: 'applicant',
    label: 'Applicant',
    hint: 'Name, contact and class applied',
    sequence: 1,
    visible: true,
    mandatory: true,
    sectionIds: ['applicant'],
    payload: { hostChrome: ['class_picker'] },
  },
  {
    key: 'family_ids',
    label: 'Family & IDs',
    hint: 'Parent / guardian and government IDs',
    sequence: 2,
    visible: true,
    mandatory: true,
    sectionIds: ['guardian', 'government_ids'],
  },
  {
    key: 'documents',
    label: 'Documents',
    hint: 'Uploads and admission paper',
    sequence: 3,
    visible: true,
    mandatory: true,
    sectionIds: ['documents'],
    payload: { hostChrome: ['paper'] },
  },
];
