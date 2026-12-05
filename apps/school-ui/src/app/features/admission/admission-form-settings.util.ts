import { DynamicFormDefinition, DynamicFormField, DynamicFormSection } from '../../shared/dynamic-form';
import { normalizeVisibilityValues } from '../../shared/dynamic-form/dynamic-form-visibility';

export const ADMISSION_FORM_KEY = 'admission_form';

export interface FormSettingsFieldRow {
  key: string;
  label: string;
  sectionId: string;
  sectionTitle: string;
  enabled: boolean;
  showInListing: boolean;
  showOnPrint: boolean;
  /** AM-3 simple show-when (aligns with custom-field visibleWhen*). */
  visibleWhenKey: string;
  visibleWhenValuesText: string;
}

export interface PrintHeaderShell {
  admissionFormShowLogo: boolean;
  admissionFormShowWatermark: boolean;
  admissionFormShowName: boolean;
  admissionFormShowAddress: boolean;
}

export function blankPrintHeaderShell(): PrintHeaderShell {
  return {
    admissionFormShowLogo: true,
    admissionFormShowWatermark: false,
    admissionFormShowName: true,
    admissionFormShowAddress: true,
  };
}

/** Flatten sections into desk rows; missing enabled defaults to true (D7). */
export function rowsFromForm(form: DynamicFormDefinition | null | undefined): FormSettingsFieldRow[] {
  const rows: FormSettingsFieldRow[] = [];
  const sections = Array.isArray(form?.sections) ? form!.sections! : [];
  for (const section of sections) {
    const sectionId = String(section?.id || section?.title || 'section').trim() || 'section';
    const sectionTitle = String(section?.title || sectionId).trim() || sectionId;
    const fields = Array.isArray(section?.fields) ? section.fields! : [];
    for (const field of fields) {
      const key = String(field?.key || '').trim();
      if (!key) continue;
      const whenValues = normalizeVisibilityValues(field?.visibleWhenValues);
      rows.push({
        key,
        label: String(field?.label || key).trim() || key,
        sectionId,
        sectionTitle,
        enabled: field?.enabled !== false,
        showInListing: field?.showInListing === true,
        showOnPrint: field?.showOnPrint !== false,
        visibleWhenKey: String(field?.visibleWhenKey || '').trim(),
        visibleWhenValuesText: whenValues.join(', '),
      });
    }
  }
  return rows;
}

export function groupRowsBySection(
  rows: FormSettingsFieldRow[],
): Array<{ sectionId: string; sectionTitle: string; fields: FormSettingsFieldRow[] }> {
  const order: string[] = [];
  const byId = new Map<string, { sectionId: string; sectionTitle: string; fields: FormSettingsFieldRow[] }>();
  for (const row of rows) {
    let group = byId.get(row.sectionId);
    if (!group) {
      group = { sectionId: row.sectionId, sectionTitle: row.sectionTitle, fields: [] };
      byId.set(row.sectionId, group);
      order.push(row.sectionId);
    }
    group.fields.push(row);
  }
  return order.map((id) => byId.get(id)!);
}

export function allEnabled(rows: FormSettingsFieldRow[]): boolean {
  return rows.length > 0 && rows.every((r) => r.enabled);
}

export function setAllEnabled(rows: FormSettingsFieldRow[], enabled: boolean): FormSettingsFieldRow[] {
  return rows.map((r) => ({ ...r, enabled }));
}

/** Sibling keys for the show-when select (exclude self). */
export function showWhenCandidateKeys(rows: FormSettingsFieldRow[], selfKey: string): string[] {
  const self = String(selfKey || '').trim();
  return rows.map((r) => r.key).filter((k) => k && k !== self);
}

/** Stamp D7 flags + AM-3 show-when (+ derived listColumns) onto a form payload copy. */
export function applyFieldFlags(
  form: DynamicFormDefinition,
  rows: FormSettingsFieldRow[],
): DynamicFormDefinition {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const sections: DynamicFormSection[] = (form.sections ?? []).map((section) => {
    const fields: DynamicFormField[] = (section.fields ?? []).map((field) => {
      const key = String(field.key || '').trim();
      const row = byKey.get(key);
      if (!row) {
        return {
          ...field,
          enabled: field.enabled !== false,
          showInListing: field.showInListing === true,
          showOnPrint: field.showOnPrint !== false,
        };
      }
      const whenKey = String(row.visibleWhenKey || '').trim();
      const whenValues = normalizeVisibilityValues(row.visibleWhenValuesText);
      return {
        ...field,
        enabled: row.enabled,
        showInListing: row.showInListing,
        showOnPrint: row.showOnPrint,
        visibleWhenKey: whenKey && whenValues.length ? whenKey : null,
        visibleWhenValues: whenKey && whenValues.length ? whenValues : [],
      };
    });
    return { ...section, fields };
  });

  const listColumns = rows.filter((r) => r.enabled && r.showInListing).map((r) => r.key);

  return {
    ...form,
    sections,
    listColumns,
  };
}

export function advancedFormBuilderHref(formKey = ADMISSION_FORM_KEY): string {
  return `/admin/forms?form=${encodeURIComponent(formKey)}`;
}
