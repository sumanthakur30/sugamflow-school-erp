import { DynamicFormDefinition, DynamicFormField } from '../../shared/dynamic-form/dynamic-form.models';
import { flattenFields } from '../../shared/dynamic-form/dynamic-form-validators';

/** AM-7 — checklist field keys on admission_form (IMAGE / ATTACHMENT / SIGNATURE). */
export type ChecklistDocMeta = {
  fieldKey: string;
  label: string;
  type: string;
  mandatory: boolean;
  fileName?: string | null;
  mediaType?: string | null;
  hasContent?: boolean;
  downloadPath?: string | null;
  uploadedAt?: string | null;
};

export function isAttachmentFieldType(type: string | null | undefined): boolean {
  const t = String(type || '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
  return t === 'ATTACHMENT' || t === 'IMAGE' || t === 'SIGNATURE';

}

export function checklistFieldsFromDefinition(
  definition: DynamicFormDefinition | null | undefined,
): DynamicFormField[] {
  return flattenFields(definition?.sections).filter(
    (f) => f?.key && f.enabled !== false && isAttachmentFieldType(f.type),
  );
}

/** Build documents[] payload entries from IMAGE/ATTACHMENT answer values (data URLs). */
export function documentsFromAnswers(
  definition: DynamicFormDefinition | null | undefined,
  answers: Record<string, unknown>,
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const field of checklistFieldsFromDefinition(definition)) {
    const raw = answers[field.key];
    const entry = toDocumentEntry(field.key, raw);
    if (entry) out.push(entry);
  }
  return out;
}

export function toDocumentEntry(
  fieldKey: string,
  raw: unknown,
): Record<string, unknown> | null {
  if (raw == null) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const row = raw as Record<string, unknown>;
    const fileName = String(row['fileName'] || '').trim();
    const contentBase64 = String(row['contentBase64'] || '').trim();
    const dataUrl = String(row['dataUrl'] || row['value'] || '').trim();
    if (!fileName && !contentBase64 && !dataUrl.startsWith('data:')) return null;
    const entry: Record<string, unknown> = {
      type: 'CHECKLIST_DOC',
      fieldKey,
      fileName: fileName || fileNameFromDataUrl(dataUrl, fieldKey),
    };
    if (row['mediaType']) entry['mediaType'] = row['mediaType'];
    if (contentBase64) entry['contentBase64'] = contentBase64;
    else if (dataUrl.startsWith('data:') && dataUrl.includes(';base64,')) {
      entry['contentBase64'] = dataUrl.slice(dataUrl.indexOf(';base64,') + 8);
      entry['mediaType'] = mediaTypeFromDataUrl(dataUrl);
    }
    return entry;
  }
  const text = String(raw).trim();
  if (!text) return null;
  if (text.startsWith('data:') && text.includes(';base64,')) {
    return {
      type: 'CHECKLIST_DOC',
      fieldKey,
      fileName: fileNameFromDataUrl(text, fieldKey),
      mediaType: mediaTypeFromDataUrl(text),
      contentBase64: text.slice(text.indexOf(';base64,') + 8),
    };
  }
  // Plain fileName marker — metadata-only (server keeps existing bytes).
  return { type: 'CHECKLIST_DOC', fieldKey, fileName: text };
}

export function mediaTypeFromDataUrl(dataUrl: string): string | null {
  if (!dataUrl.startsWith('data:')) return null;
  const semi = dataUrl.indexOf(';');
  if (semi <= 5) return null;
  return dataUrl.slice(5, semi);
}

export function fileNameFromDataUrl(dataUrl: string, fieldKey: string): string {
  const mt = mediaTypeFromDataUrl(dataUrl)?.toLowerCase() || '';
  let ext = '.bin';
  if (mt.includes('pdf')) ext = '.pdf';
  else if (mt.includes('png')) ext = '.png';
  else if (mt.includes('jpeg') || mt.includes('jpg')) ext = '.jpg';
  else if (mt.includes('webp')) ext = '.webp';
  else if (mt.startsWith('image/')) ext = '.img';
  return `${fieldKey}${ext}`;
}

export function attachmentDisplayName(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object' && !Array.isArray(value)) {
    return String((value as Record<string, unknown>)['fileName'] || '').trim();
  }
  const text = String(value).trim();
  if (!text) return '';
  if (text.startsWith('data:')) {
    return fileNameFromDataUrl(text, 'upload');
  }
  return text;
}

/** Merge server documentChecklist metadata onto form checklist fields for the detail desk. */
export function resolveChecklistStatus(
  definition: DynamicFormDefinition | null | undefined,
  documentChecklist: Array<Record<string, unknown>> | null | undefined,
  documents: Array<Record<string, unknown>> | null | undefined,
): ChecklistDocMeta[] {
  const byKey = new Map<string, Record<string, unknown>>();
  for (const row of documentChecklist || []) {
    const key = String(row?.['fieldKey'] || '').trim();
    if (key) byKey.set(key, row);
  }
  for (const row of documents || []) {
    if (String(row?.['type'] || '') !== 'CHECKLIST_DOC') continue;
    const key = String(row?.['fieldKey'] || '').trim();
    if (key && !byKey.has(key)) byKey.set(key, row);
  }
  return checklistFieldsFromDefinition(definition).map((field) => {
    const meta = byKey.get(field.key);
    return {
      fieldKey: field.key,
      label: field.label || field.key,
      type: String(field.type || 'ATTACHMENT').toUpperCase(),
      mandatory: !!(field.mandatory || field.required),
      fileName: meta ? String(meta['fileName'] || '') || null : null,
      mediaType: meta ? String(meta['mediaType'] || '') || null : null,
      hasContent: meta ? meta['hasContent'] === true || !!meta['contentBase64'] : false,
      downloadPath: meta ? String(meta['downloadPath'] || '') || null : null,
      uploadedAt: meta ? String(meta['uploadedAt'] || '') || null : null,
    };
  });
}

export function missingRequiredLabels(rows: ChecklistDocMeta[]): string[] {
  // hasContent (stored bytes) is the approve gate; fileName alone is not enough.
  return rows.filter((r) => r.mandatory && !r.hasContent).map((r) => r.label);
}
