import {
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  FormLayoutMode,
} from '../../shared/dynamic-form';

/** Keys written by the host class picker — hidden from sf-dynamic-form inputs. */
const CLASS_PART_KEYS = new Set([
  'classgrade',
  'grade',
  'sectionletter',
  'section',
  'sectionname',
]);

const CLASS_APPLIED_KEYS = new Set(['classapplied', 'classsection', 'class']);

export function normalizeFieldKey(key: string): string {
  return String(key || '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

export function isClassAppliedKey(key: string): boolean {
  return CLASS_APPLIED_KEYS.has(normalizeFieldKey(key));
}

export function isClassPartKey(key: string): boolean {
  return CLASS_PART_KEYS.has(normalizeFieldKey(key));
}

export function resolveFormVersion(form: unknown, bootstrapVersion?: unknown): number | null {
  const fromBoot = asInt(bootstrapVersion);
  if (fromBoot != null) return fromBoot;
  if (!form || typeof form !== 'object') return null;
  const row = form as Record<string, unknown>;
  return asInt(row['formVersion'] ?? row['version']);
}

function asInt(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** Map live form payload → engine definition (layout + conditionals preserved). */
export function toDynamicFormDefinition(
  form: any,
  options?: { formKey?: string; formVersion?: number | null },
): DynamicFormDefinition {
  const sections: DynamicFormSection[] = Array.isArray(form?.sections)
    ? form.sections.map((section: any, index: number) => ({
        id: String(section?.id ?? `section-${index}`),
        title: String(section?.title ?? `Section ${index + 1}`),
        repeatable: !!section?.repeatable,
        fields: (section?.fields ?? []).map((field: any) => normalizeField(field)),
      }))
    : [];

  const layoutRaw = String(form?.layoutMode || 'SINGLE')
    .toUpperCase()
    .replace(/-/g, '_');
  const layoutMode = (['SINGLE', 'TABS', 'WIZARD_STEPS'].includes(layoutRaw)
    ? layoutRaw
    : 'SINGLE') as FormLayoutMode;

  return {
    formKey: String(options?.formKey || form?.formKey || ''),
    title: form?.title ? String(form.title) : undefined,
    layoutMode,
    sections,
    validationRules: Array.isArray(form?.validationRules) ? form.validationRules : [],
    conditionalVisibility: Array.isArray(form?.conditionalVisibility)
      ? form.conditionalVisibility
      : [],
    listColumns: Array.isArray(form?.listColumns) ? form.listColumns.map(String) : undefined,
    formVersion: options?.formVersion ?? resolveFormVersion(form),
  };
}

function normalizeField(field: any): DynamicFormField {
  const optionsRaw = field?.options ?? field?.choices ?? [];
  const options = Array.isArray(optionsRaw)
    ? optionsRaw.map((o: unknown) => String(o)).filter(Boolean)
    : [];
  return {
    key: String(field?.key || ''),
    label: String(field?.label ?? field?.key ?? ''),
    type: String(field?.type ?? 'TEXTBOX').toUpperCase().replace(/-/g, '_'),
    mandatory: !!(field?.mandatory ?? field?.required),
    required: !!(field?.required ?? field?.mandatory),
    options,
    helpText: field?.helpText ?? null,
    placeholder: field?.placeholder ?? null,
    enabled: field?.enabled !== false,
    // D7 / AM-5: listing is opt-in (catalog + Form Settings stamp true explicitly).
    showInListing: field?.showInListing === true,
    showOnPrint: field?.showOnPrint !== false,
    showInReports: field?.showInReports,
    showOnIdCard: field?.showOnIdCard,
    catalogKey: field?.catalogKey ?? null,
    minValue: field?.minValue ?? null,
    maxValue: field?.maxValue ?? null,
    maxLength: field?.maxLength ?? null,
    pattern: field?.pattern ?? null,
    rendererId: field?.rendererId ?? null,
    visibleWhenKey: field?.visibleWhenKey ?? null,
    visibleWhenValues: Array.isArray(field?.visibleWhenValues)
      ? field.visibleWhenValues.map(String)
      : null,
  };
}

/** Standard ABO set; empty / unset = not specified (matches student masters). */
export const DEFAULT_BLOOD_GROUP_OPTIONS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

/**
 * Runtime definition for Admission create/edit:
 * - hides grade/section part keys (host class picker owns them)
 * - hides classApplied (host class picker)
 * - injects house / blood-group options when missing
 * - soft-injects bloodGroup into Applicant when the published form lacks it
 */
export function toAdmissionRuntimeDefinition(
  definition: DynamicFormDefinition,
  opts?: {
    houseOptions?: string[];
    bloodGroupOptions?: string[];
    hideClassPickerFields?: boolean;
  },
): DynamicFormDefinition {
  const houseOptions = opts?.houseOptions ?? ['Red', 'Blue', 'Green', 'Yellow'];
  const bloodGroupOptions =
    opts?.bloodGroupOptions?.length
      ? opts.bloodGroupOptions
      : [...DEFAULT_BLOOD_GROUP_OPTIONS];
  const hideClass = opts?.hideClassPickerFields !== false;
  const hasChecklist = (definition.sections ?? []).some((section) =>
    (section.fields ?? []).some((field) => {
      if (field?.enabled === false) return false;
      const t = String(field?.type || '')
        .toUpperCase()
        .replace(/-/g, '_');
      return t === 'ATTACHMENT' || t === 'IMAGE' || t === 'SIGNATURE';
    }),
  );
  const hasBloodGroup = (definition.sections ?? []).some((section) =>
    (section.fields ?? []).some((field) => normalizeFieldKey(field.key) === 'bloodgroup'),
  );
  let sections: DynamicFormSection[] = (definition.sections ?? []).map((section) => ({
    ...section,
    fields: (section.fields ?? []).map((field) => {
      let next: DynamicFormField = { ...field };
      if (hideClass && (isClassAppliedKey(field.key) || isClassPartKey(field.key))) {
        next = { ...next, enabled: false };
      }
      // AM-7 — documentsComplete is derived from required uploads when checklist fields exist.
      if (hasChecklist && field.key === 'documentsComplete') {
        next = { ...next, enabled: false };
      }
      if (field.key === 'house' && !(next.options?.length)) {
        next = { ...next, type: 'DROPDOWN', options: [...houseOptions] };
      }
      if (normalizeFieldKey(field.key) === 'bloodgroup') {
        next = {
          ...next,
          type: 'DROPDOWN',
          options: mergeChoiceOptions(next.options, bloodGroupOptions),
        };
      }
      return next;
    }),
  }));

  if (!hasBloodGroup) {
    sections = injectBloodGroupField(sections, bloodGroupOptions);
  }

  return { ...definition, sections };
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

/** Soft-inject Blood Group after DOB/age in Applicant (or first) section. */
function injectBloodGroupField(
  sections: DynamicFormSection[],
  bloodGroupOptions: string[],
): DynamicFormSection[] {
  if (!sections.length) {
    return [
      {
        id: 'applicant',
        title: 'Applicant',
        fields: [bloodGroupField(bloodGroupOptions)],
      },
    ];
  }
  const targetIndex = Math.max(
    0,
    sections.findIndex((s) => String(s.id || '').toLowerCase() === 'applicant'),
  );
  return sections.map((section, index) => {
    if (index !== targetIndex) {
      return section;
    }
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
    fields.splice(insertAt, 0, bloodGroupField(bloodGroupOptions));
    return { ...section, fields };
  });
}

function bloodGroupField(options: string[]): DynamicFormField {
  return {
    key: 'bloodGroup',
    label: 'Blood Group',
    type: 'DROPDOWN',
    mandatory: false,
    required: false,
    options: [...options],
    enabled: true,
    showInListing: false,
    showOnPrint: true,
  };
}

/** Public form schema → engine definition (flat fields promoted to one section). */
export function toPublicFormDefinition(schema: any): DynamicFormDefinition {
  if (Array.isArray(schema?.sections) && schema.sections.length) {
    return toDynamicFormDefinition(schema, {
      formKey: schema?.formKey,
      formVersion: resolveFormVersion(schema, schema?.formVersion),
    });
  }
  const flat = Array.isArray(schema?.fields) ? schema.fields : [];
  if (flat.length) {
    return toDynamicFormDefinition(
      {
        formKey: schema?.formKey,
        title: schema?.title,
        layoutMode: schema?.layoutMode || 'SINGLE',
        sections: [{ id: 'main', title: schema?.title || 'Form', fields: flat }],
        conditionalVisibility: schema?.conditionalVisibility,
        version: schema?.formVersion ?? schema?.version,
      },
      { formKey: schema?.formKey, formVersion: resolveFormVersion(schema, schema?.formVersion) },
    );
  }
  return toDynamicFormDefinition(
    {
      formKey: schema?.formKey || 'public_form',
      title: schema?.title || 'Registration form',
      layoutMode: 'SINGLE',
      sections: [
        {
          id: 'main',
          title: 'Registration',
          fields: [
            { key: 'fullName', label: 'Student name', type: 'TEXTBOX', mandatory: true },
            { key: 'mobile', label: 'Mobile', type: 'PHONE', mandatory: true },
            { key: 'classApplied', label: 'Class applied', type: 'TEXTBOX', mandatory: false },
            { key: 'email', label: 'Email', type: 'EMAIL', mandatory: false },
          ],
        },
      ],
    },
    { formKey: schema?.formKey, formVersion: resolveFormVersion(schema, schema?.formVersion) },
  );
}

/**
 * Applied class chrome for admission pickers (D8).
 * Pass the institution terminology `class` noun (defaults to Grade for CBSE-style demos).
 */
export function classAppliedLabel(grade: string, section: string, classNoun = 'Grade'): string {
  if (!grade || !section) return '';
  const noun = String(classNoun || 'Grade').trim() || 'Grade';
  return `${noun} ${grade}-${section}`;
}

/** @deprecated Prefer shared academic parseClassLabel — re-exported for existing imports. */
export { parseClassLabel } from '../../shared/academic/academic-class-choices';
