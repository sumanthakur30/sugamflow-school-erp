/**
 * SPM-3 — Student Add/Edit ↔ shared Dynamic Form Engine (AM-1+).
 * Reuses admission `toDynamicFormDefinition`; does not invent a second form engine.
 */
import {
  DynamicAnswers,
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  DynamicFormValue,
  FormLayoutMode,
} from '../../shared/dynamic-form';
import {
  DEFAULT_BLOOD_GROUP_OPTIONS,
  isClassAppliedKey,
  isClassPartKey,
  toDynamicFormDefinition,
} from '../admission/admission-dynamic-form.util';
import { AdmitMode } from './student-wizard.util';

/** localStorage kill-switch: `sf.student-dynamic-forms=0` restores legacy templates. Default ON. */
export const STUDENT_DYNAMIC_FORMS_PREF = 'sf.student-dynamic-forms';

export function studentDynamicFormsEnabled(): boolean {
  try {
    return localStorage.getItem(STUDENT_DYNAMIC_FORMS_PREF) !== '0';
  } catch {
    return true;
  }
}

export interface StudentEditRuntimeOptions {
  houseOptions?: string[];
  genderOptions?: string[];
  bloodGroupOptions?: string[];
  /** Extra profile keys shown even when missing from configured student_master. */
  editableExtraKeys?: string[];
  /** Answer key for guardians array — never rendered as a scalar field. */
  guardiansAnswerKey?: string;
}

const DEFAULT_HOUSE = ['Red', 'Blue', 'Green', 'Yellow'];
const DEFAULT_GENDER = ['Male', 'Female', 'Other'];

const EXTRA_LABELS: Record<string, string> = {
  gender: 'Gender',
  fatherName: 'Father name',
  parentName: 'Parent name',
  rollNo: 'Roll number',
  house: 'House',
  category: 'Category',
  classSection: 'Class / section',
  dateOfBirth: 'Date of birth',
  address: 'Address',
  bloodGroup: 'Blood Group',
  aadhaar: 'Aadhaar',
  penNumber: 'PEN number',
  apaarId: 'APAAR ID',
  samagraId: 'Samagra ID',
  schoolStudentId: 'School student ID',
};

/**
 * Runtime definition for Master edit:
 * - hides grade/section part keys + classApplied (host class picker)
 * - hides guardians array key
 * - injects house / gender / blood-group options
 * - soft-injects bloodGroup after age/DOB when the published form lacks it
 * - appends common extras under "More" when absent from configured form
 */
export function toStudentEditRuntimeDefinition(
  form: unknown,
  opts?: StudentEditRuntimeOptions,
): DynamicFormDefinition {
  const houseOptions = opts?.houseOptions?.length ? opts.houseOptions : DEFAULT_HOUSE;
  const genderOptions = opts?.genderOptions?.length ? opts.genderOptions : DEFAULT_GENDER;
  const bloodGroupOptions = opts?.bloodGroupOptions?.length
    ? opts.bloodGroupOptions
    : [...DEFAULT_BLOOD_GROUP_OPTIONS];
  const guardiansKey = opts?.guardiansAnswerKey || 'guardians';
  const base = toDynamicFormDefinition(form, {
    formKey: String((form as { formKey?: string } | null)?.formKey || 'student_master'),
  });

  const seen = new Set<string>();
  let sections: DynamicFormSection[] = (base.sections ?? []).map((section) => ({
    ...section,
    fields: (section.fields ?? [])
      .filter((field) => field.key && field.key !== guardiansKey && field.key !== 'guardians')
      .map((field) => {
        seen.add(field.key);
        return normalizeEditField(field, { houseOptions, genderOptions, bloodGroupOptions });
      }),
  }));

  if (!seen.has('bloodGroup') && !hasBloodGroupField(sections)) {
    sections = injectBloodGroupField(sections, bloodGroupOptions);
    seen.add('bloodGroup');
  }

  const extras: DynamicFormField[] = [];
  for (const key of opts?.editableExtraKeys ?? []) {
    if (!key || seen.has(key) || isClassPartKey(key) || isClassAppliedKey(key)) continue;
    if (key === guardiansKey || key === 'guardians') continue;
    if (key === 'bloodGroup') continue; // handled via soft-inject above
    seen.add(key);
    extras.push(
      normalizeEditField(
        {
          key,
          label: EXTRA_LABELS[key] || prettyLabel(key),
          type: extraType(key),
          mandatory: key === 'house',
          options:
            key === 'house'
              ? houseOptions
              : key === 'gender'
                ? genderOptions
                : key === 'bloodGroup'
                  ? bloodGroupOptions
                  : undefined,
        },
        { houseOptions, genderOptions, bloodGroupOptions },
      ),
    );
  }
  if (extras.length) {
    sections.push({ id: '_more', title: 'More', fields: extras });
  }

  // Host owns classApplied / class parts — disable in engine so they do not double-render.
  for (const section of sections) {
    section.fields = (section.fields ?? []).map((field) => {
      if (isClassAppliedKey(field.key) || isClassPartKey(field.key)) {
        return { ...field, enabled: false };
      }
      // House stays in definition for completeness but Master keeps a required host strip.
      if (field.key === 'house') {
        return { ...field, enabled: false, options: [...houseOptions], type: 'DROPDOWN' };
      }
      return field;
    });
  }

  return {
    ...base,
    formKey: base.formKey || 'student_master',
    layoutMode: 'TABS',
    sections,
  };
}

function normalizeEditField(
  field: DynamicFormField,
  opts: {
    houseOptions: string[];
    genderOptions: string[];
    bloodGroupOptions: string[];
  },
): DynamicFormField {
  let next: DynamicFormField = { ...field, type: String(field.type || 'TEXTBOX').toUpperCase() };
  if (field.key === 'house') {
    next = {
      ...next,
      type: 'DROPDOWN',
      mandatory: true,
      options: next.options?.length ? next.options : [...opts.houseOptions],
    };
  }
  if (field.key === 'gender') {
    next = {
      ...next,
      type: 'DROPDOWN',
      options: next.options?.length ? next.options : [...opts.genderOptions],
    };
  }
  if (normalizeFieldKey(field.key) === 'bloodgroup') {
    next = {
      ...next,
      key: 'bloodGroup',
      label: next.label || 'Blood Group',
      type: 'DROPDOWN',
      options: mergeChoiceOptions(next.options, opts.bloodGroupOptions),
      enabled: next.enabled !== false,
    };
  }
  if (field.key === 'dateOfBirth') {
    next = { ...next, type: 'DATE' };
  }
  if (field.key === 'email' || field.key.endsWith('Email')) {
    next = { ...next, type: next.type === 'TEXTBOX' ? 'EMAIL' : next.type };
  }
  return next;
}

function extraType(key: string): string {
  if (key === 'hostel' || key === 'transport' || key === 'scholarship') return 'CHECKBOX';
  if (key === 'gender' || key === 'house' || key === 'bloodGroup') return 'DROPDOWN';
  if (key === 'dateOfBirth') return 'DATE';
  return 'TEXTBOX';
}

function normalizeFieldKey(key: string | undefined | null): string {
  return String(key || '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function mergeChoiceOptions(existing: string[] | undefined, required: string[]): string[] {
  const out: string[] = [];
  for (const value of [...(existing ?? []), ...required]) {
    const trimmed = String(value || '').trim();
    if (trimmed && !out.includes(trimmed)) {
      out.push(trimmed);
    }
  }
  return out;
}

function hasBloodGroupField(sections: DynamicFormSection[]): boolean {
  return sections.some((section) =>
    (section.fields ?? []).some((field) => normalizeFieldKey(field.key) === 'bloodgroup'),
  );
}

/** Soft-inject Blood Group after age/DOB in main/personal/profile (or first) section. */
function injectBloodGroupField(
  sections: DynamicFormSection[],
  bloodGroupOptions: string[],
): DynamicFormSection[] {
  const field: DynamicFormField = {
    key: 'bloodGroup',
    label: 'Blood Group',
    type: 'DROPDOWN',
    mandatory: false,
    required: false,
    options: [...bloodGroupOptions],
    enabled: true,
  };
  if (!sections.length) {
    return [{ id: 'main', title: 'Student', fields: [field] }];
  }
  const preferred = ['main', 'personal', 'profile', 'applicant', 'student'];
  let targetIndex = sections.findIndex((s) => preferred.includes(String(s.id || '').toLowerCase()));
  if (targetIndex < 0) targetIndex = 0;
  return sections.map((section, index) => {
    if (index !== targetIndex) return section;
    const fields = [...(section.fields ?? [])];
    const after = fields.findIndex((f) => {
      const key = normalizeFieldKey(f.key);
      return key === 'dateofbirth' || key === 'age';
    });
    const insertAt =
      after >= 0
        ? after +
          (normalizeFieldKey(fields[after]?.key) === 'dateofbirth' &&
          normalizeFieldKey(fields[after + 1]?.key) === 'age'
            ? 2
            : 1)
        : Math.min(fields.length, 1);
    fields.splice(insertAt, 0, field);
    return { ...section, fields };
  });
}

function prettyLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export interface AdmitFormChoiceOptions {
  genders?: string[];
  bloodGroups?: string[];
  categories?: string[];
  nationalities?: string[];
  religions?: string[];
  motherTongues?: string[];
  admissionTypes?: string[];
  contacts?: { value: string; label: string }[];
  sessions?: { key: string; label: string }[];
  branches?: { key: string; label: string }[];
  /** When false, academic session/branch/class stay host-owned (search pickers). */
  includeAcademicSelects?: boolean;
}

/**
 * Built-in admit definition for AddStudentPanel (quick / wizard / full).
 * Host owns photo, class/section search, session/branch selects, documents, fees, transport.
 * Host also owns the wizard stepper — engine layout stays SINGLE; pass `step` to filter sections.
 */
export function buildStudentAdmitDefinition(
  mode: AdmitMode,
  opts?: AdmitFormChoiceOptions & { step?: number },
): DynamicFormDefinition {
  const genders = opts?.genders?.length ? opts.genders : DEFAULT_GENDER;
  const bloodGroups = opts?.bloodGroups?.length
    ? opts.bloodGroups
    : ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const categories = opts?.categories?.length
    ? opts.categories
    : ['General', 'OBC', 'SC', 'ST', 'EWS', 'Other'];
  const nationalities = opts?.nationalities?.length ? opts.nationalities : ['Indian', 'Other'];
  const religions = opts?.religions?.length
    ? opts.religions
    : ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Other'];
  const motherTongues = opts?.motherTongues?.length
    ? opts.motherTongues
    : ['Hindi', 'English', 'Urdu', 'Sanskrit', 'Other'];
  const admissionTypes = opts?.admissionTypes?.length ? opts.admissionTypes : ['New', 'Transfer'];
  const contacts = opts?.contacts?.length
    ? opts.contacts
    : [
        { value: 'FATHER', label: 'Father' },
        { value: 'MOTHER', label: 'Mother' },
        { value: 'GUARDIAN', label: 'Guardian' },
      ];

  const personal: DynamicFormSection = {
    id: 'personal',
    title: 'Personal Information',
    fields: [
      field('firstName', 'Student first name', 'TEXTBOX', true),
      field('middleName', 'Middle name', 'TEXTBOX'),
      field('lastName', 'Last name', 'TEXTBOX', true),
      field('dateOfBirth', 'Date of birth', 'DATE', true),
      field('gender', 'Gender', 'DROPDOWN', true, genders),
      field('bloodGroup', 'Blood group', 'DROPDOWN', false, bloodGroups),
      field('nationality', 'Nationality', 'DROPDOWN', false, nationalities),
      field('otherNationality', 'Nationality (other)', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'nationality',
        visibleWhenValues: ['Other'],
      }),
      field('religion', 'Religion', 'DROPDOWN', false, religions),
      field('otherReligion', 'Religion (other)', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'religion',
        visibleWhenValues: ['Other'],
      }),
      field('category', 'Category', 'DROPDOWN', false, categories),
      field('otherCategory', 'Category (other)', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'category',
        visibleWhenValues: ['Other'],
      }),
      field('motherTongue', 'Mother tongue', 'DROPDOWN', false, motherTongues),
      field('otherMotherTongue', 'Mother tongue (other)', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'motherTongue',
        visibleWhenValues: ['Other'],
      }),
      field('aadhaar', 'Aadhaar number', 'TEXTBOX'),
    ],
  };

  // Session / branch / class stay host-owned (labelled selects + search).
  const academic: DynamicFormSection = {
    id: 'academic',
    title: 'Academic details',
    fields: [
      field('admissionDate', 'Admission date', 'DATE', true),
      field('rollNo', 'Roll number', 'TEXTBOX'),
      field('admissionType', 'Admission type', 'DROPDOWN', false, admissionTypes),
      field('status', 'Student status', 'DROPDOWN', false, ['ACTIVE', 'INACTIVE']),
      field('previousSchool', 'Previous school name', 'TEXTBOX'),
      field('previousClass', 'Previous class', 'TEXTBOX'),
      field('previousTcNumber', 'Previous school TC number', 'TEXTBOX'),
    ],
  };

  const family: DynamicFormSection = {
    id: 'family',
    title: 'Parent & Guardian Information',
    fields: [
      field(
        'primaryContact',
        'Primary contact',
        'DROPDOWN',
        false,
        contacts.map((c) => c.value),
      ),
      field('fatherName', 'Father full name', 'TEXTBOX'),
      field('fatherMobile', 'Father mobile number', 'PHONE'),
      field('fatherWhatsapp', 'Father WhatsApp number', 'PHONE'),
      field('fatherEmail', 'Father email', 'EMAIL'),
      field('fatherOccupation', 'Father occupation', 'TEXTBOX'),
      field('fatherEducation', 'Father education', 'TEXTBOX'),
      field('fatherAadhaar', 'Father Aadhaar number', 'TEXTBOX'),
      field('motherName', 'Mother full name', 'TEXTBOX'),
      field('motherMobile', 'Mother mobile number', 'PHONE'),
      field('motherWhatsapp', 'Mother WhatsApp number', 'PHONE'),
      field('motherEmail', 'Mother email', 'EMAIL'),
      field('motherOccupation', 'Mother occupation', 'TEXTBOX'),
      field('motherEducation', 'Mother education', 'TEXTBOX'),
      field('motherAadhaar', 'Mother Aadhaar number', 'TEXTBOX'),
      field('guardianDifferent', 'Guardian is different from parents', 'CHECKBOX'),
      field('guardianName', 'Guardian name', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'guardianDifferent',
        visibleWhenValues: ['true'],
      }),
      field('guardianRelation', 'Relationship with student', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'guardianDifferent',
        visibleWhenValues: ['true'],
      }),
      field('guardianMobile', 'Guardian mobile number', 'PHONE', false, undefined, {
        visibleWhenKey: 'guardianDifferent',
        visibleWhenValues: ['true'],
      }),
      field('guardianEmail', 'Guardian email', 'EMAIL', false, undefined, {
        visibleWhenKey: 'guardianDifferent',
        visibleWhenValues: ['true'],
      }),
      field('guardianAddress', 'Guardian address', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'guardianDifferent',
        visibleWhenValues: ['true'],
      }),
    ],
  };

  const address: DynamicFormSection = {
    id: 'address',
    title: 'Address Information',
    fields: [
      field('permanentAddress', 'Permanent address line 1', 'TEXTBOX'),
      field('permanentAddressLine2', 'Permanent address line 2', 'TEXTBOX'),
      field('permanentState', 'Permanent state', 'TEXTBOX'),
      field('permanentDistrict', 'Permanent district', 'TEXTBOX'),
      field('permanentCity', 'Permanent city', 'TEXTBOX'),
      field('permanentPin', 'Permanent PIN code', 'TEXTBOX'),
      field('sameAddress', 'Current address same as permanent', 'CHECKBOX'),
      field('address', 'Current address line 1', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
      field('addressLine2', 'Current address line 2', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
      field('state', 'Current state', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
      field('district', 'Current district', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
      field('city', 'Current city', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
      field('pinCode', 'Current PIN code', 'TEXTBOX', false, undefined, {
        visibleWhenKey: 'sameAddress',
        visibleWhenValues: ['false'],
      }),
    ],
  };

  const additional: DynamicFormSection = {
    id: 'additional',
    title: 'Additional Information',
    fields: [
      field('medicalInfo', 'Medical information', 'TEXTAREA'),
      field('allergies', 'Allergies', 'TEXTBOX'),
      field('emergencyContactName', 'Emergency contact name', 'TEXTBOX'),
      field('emergencyContactNumber', 'Emergency contact number', 'PHONE'),
      field('previousRemarks', 'Previous academic remarks', 'TEXTAREA'),
      field('specialInstructions', 'Special instructions', 'TEXTAREA'),
    ],
  };

  const quick: DynamicFormSection = {
    id: 'quick',
    title: 'Quick Admit',
    fields: [
      field('firstName', 'Student first name', 'TEXTBOX', true),
      field('lastName', 'Last name', 'TEXTBOX', true),
      field('dateOfBirth', 'Date of birth', 'DATE', true),
      field('gender', 'Gender', 'DROPDOWN', true, genders),
      field('fatherName', 'Parent or guardian name', 'TEXTBOX', true),
      field('fatherMobile', 'Parent mobile number', 'PHONE', true),
    ],
  };

  const allById: Record<string, DynamicFormSection> = {
    personal,
    academic,
    family,
    address,
    additional,
    quick,
  };

  let sectionIds: string[];
  if (mode === 'quick') {
    sectionIds = ['quick'];
  } else if (mode === 'wizard') {
    const step = Math.min(3, Math.max(1, opts?.step ?? 1));
    if (step === 1) sectionIds = ['personal', 'academic'];
    else if (step === 2) sectionIds = ['family', 'address'];
    else sectionIds = ['additional'];
  } else {
    sectionIds = ['personal', 'academic', 'family', 'address', 'additional'];
  }

  const sections = sectionIds.map((id) => allById[id]).filter(Boolean);
  const layoutMode: FormLayoutMode = 'SINGLE';

  return {
    formKey: 'student_admit',
    title: 'Add student',
    layoutMode,
    sections,
  };
}

function field(
  key: string,
  label: string,
  type: string,
  mandatory = false,
  options?: string[],
  visibility?: { visibleWhenKey: string; visibleWhenValues: string[] },
): DynamicFormField {
  return {
    key,
    label,
    type,
    mandatory,
    required: mandatory,
    options,
    enabled: true,
    visibleWhenKey: visibility?.visibleWhenKey ?? null,
    visibleWhenValues: visibility?.visibleWhenValues ?? null,
  };
}

/** Keys that stay host-owned on the Add panel (search pickers / uploads). */
export const ADMIT_HOST_KEYS = new Set([
  'className',
  'otherClass',
  'section',
  'otherSection',
  'classQuery',
  'sectionQuery',
  'photo',
  'feeStructureKey',
  'concessionKey',
  'transportRequired',
  'transportRoute',
  'transportRouteId',
  'transportRouteName',
  'transportStop',
  'pickupPoint',
  'dropPoint',
]);

export function answersFromRecord(source: Record<string, unknown>, keys: string[]): DynamicAnswers {
  const out: DynamicAnswers = {};
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') {
      out[key] = value;
    } else if (typeof value === 'number') {
      out[key] = value;
    } else if (value == null) {
      out[key] = '';
    } else {
      out[key] = String(value);
    }
  }
  return out;
}

export function applyAnswersToRecord(
  target: Record<string, unknown>,
  answers: DynamicAnswers,
  keys?: string[],
): void {
  const list = keys ?? Object.keys(answers);
  for (const key of list) {
    if (!(key in answers)) continue;
    const value = answers[key] as DynamicFormValue;
    if (typeof target[key] === 'boolean' || key === 'guardianDifferent' || key === 'sameAddress' || key === 'transportRequired') {
      target[key] = value === true || value === 'true' || value === 'True' || value === '1' || value === 'yes';
    } else if (value == null) {
      target[key] = '';
    } else if (Array.isArray(value)) {
      target[key] = value.join(', ');
    } else {
      target[key] = value;
    }
  }
}

export function admitDefinitionFieldKeys(definition: DynamicFormDefinition | null | undefined): string[] {
  const keys: string[] = [];
  for (const section of definition?.sections ?? []) {
    for (const field of section.fields ?? []) {
      if (field.key && !keys.includes(field.key)) keys.push(field.key);
    }
  }
  return keys;
}

/** Full admit answers from the host record, including steps that are not on screen. */
export function collectAdmitAnswersFromRecord(
  source: Record<string, unknown>,
  definition: DynamicFormDefinition | null | undefined,
): DynamicAnswers {
  return answersFromRecord(source, admitDefinitionFieldKeys(definition));
}

/** Sync current address from permanent when sameAddress is checked. */
export function syncSameAddressAnswers(answers: DynamicAnswers): DynamicAnswers {
  const same =
    answers['sameAddress'] === true ||
    answers['sameAddress'] === 'true' ||
    answers['sameAddress'] === 'True' ||
    answers['sameAddress'] === 1 ||
    answers['sameAddress'] === '1' ||
    answers['sameAddress'] == null ||
    answers['sameAddress'] === '';
  if (!same) return answers;
  return {
    ...answers,
    sameAddress: true,
    address: answers['permanentAddress'] ?? '',
    addressLine2: answers['permanentAddressLine2'] ?? '',
    state: answers['permanentState'] ?? '',
    district: answers['permanentDistrict'] ?? '',
    city: answers['permanentCity'] ?? '',
    pinCode: answers['permanentPin'] ?? '',
  };
}
