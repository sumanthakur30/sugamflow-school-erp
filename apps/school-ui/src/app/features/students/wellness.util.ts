export type WellnessCategory = 'HEALTH' | 'DISCIPLINE';

export type WellnessStatus = 'OPEN' | 'MONITORING' | 'RESOLVED' | 'CLOSED';

export type WellnessSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type WellnessStudent = {
  id?: string;
  admissionNo?: string;
  fullName?: string;
  classSection?: string;
  status?: string;
  bloodGroup?: string;
  allergies?: string;
};

export type WellnessRecord = {
  id?: string;
  studentId?: string;
  category?: WellnessCategory | string;
  recordType?: string;
  severity?: WellnessSeverity | string | null;
  status?: WellnessStatus | string;
  title?: string;
  notes?: string;
  occurredAt?: string | null;
  student?: WellnessStudent | null;
};

export type WellnessSummary = {
  total?: number;
  healthOpen?: number;
  disciplineOpen?: number;
  monitoring?: number;
};

export const HEALTH_TYPES = [
  { value: 'INFIRMARY_VISIT', label: 'Infirmary visit' },
  { value: 'ALLERGY', label: 'Allergy' },
  { value: 'MEDICATION', label: 'Medication' },
  { value: 'COUNSELING', label: 'Counseling' },
  { value: 'OTHER_HEALTH', label: 'Other health' },
] as const;

export const DISCIPLINE_TYPES = [
  { value: 'INCIDENT', label: 'Incident' },
  { value: 'WARNING', label: 'Warning' },
  { value: 'DETENTION', label: 'Detention' },
  { value: 'SUSPENSION', label: 'Suspension' },
  { value: 'OTHER_DISCIPLINE', label: 'Other discipline' },
] as const;

export const WELLNESS_STATUSES = [
  { value: 'OPEN', label: 'Open' },
  { value: 'MONITORING', label: 'Monitoring' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
] as const;

export const WELLNESS_SEVERITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
] as const;

export function recordTypesFor(category: WellnessCategory | string | null | undefined) {
  return category === 'DISCIPLINE' ? DISCIPLINE_TYPES : HEALTH_TYPES;
}

export function recordTypeLabel(type: string | null | undefined): string {
  if (!type) return '—';
  const all = [...HEALTH_TYPES, ...DISCIPLINE_TYPES];
  return all.find((row) => row.value === type)?.label ?? type.replaceAll('_', ' ').toLowerCase();
}

export function statusClass(status: string | null | undefined): string {
  switch ((status || '').toUpperCase()) {
    case 'OPEN':
      return 'pill warn';
    case 'MONITORING':
      return 'pill info';
    case 'RESOLVED':
      return 'pill ok';
    case 'CLOSED':
      return 'pill muted';
    default:
      return 'pill';
  }
}

export function categoryClass(category: string | null | undefined): string {
  return (category || '').toUpperCase() === 'DISCIPLINE' ? 'pill warn' : 'pill info';
}

export function formatOccurredAt(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDateInputValue(value: string | null | undefined): string {
  if (!value) {
    return new Date().toISOString().slice(0, 10);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

export function draftValid(draft: {
  studentId?: string;
  category?: string;
  recordType?: string;
  title?: string;
}): boolean {
  return Boolean(
    draft.studentId?.trim() &&
      draft.category?.trim() &&
      draft.recordType?.trim() &&
      draft.title?.trim(),
  );
}
