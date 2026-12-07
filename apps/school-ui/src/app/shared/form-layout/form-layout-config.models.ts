/** Form Layout Configuration — Phase 2 DTOs (mirror list-config effective shape). */

export interface EffectiveFormTab {
  key: string;
  label?: string;
  hint?: string | null;
  sectionIds?: string[];
  visible?: boolean;
  sequence?: number;
  mandatory?: boolean;
  locked?: boolean;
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
}

export const FORM_STUDENTS_ADMIT = 'students.admit';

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
