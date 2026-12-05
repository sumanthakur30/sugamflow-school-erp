export type AssignmentFilter = '' | 'PUBLISHED' | 'DRAFT' | 'CLOSED' | 'DUE_SOON' | 'OVERDUE';

export type HomeworkRow = {
  id: string;
  title?: string;
  description?: string;
  subjectKey?: string;
  classSection?: string;
  sectionId?: string;
  dueAt?: string;
  status?: string;
  createdAt?: string;
};

export type HomeworkSubmission = {
  id: string;
  studentName?: string;
  admissionNo?: string;
  status?: string;
  body?: string;
  submittedAt?: string;
  gradedMarks?: number | string | null;
  feedback?: string | null;
  _marks?: number | string | null;
  _feedback?: string;
};

export function normalizedStatus(item: Pick<HomeworkRow, 'status'>): string {
  return String(item.status || 'PUBLISHED').toUpperCase();
}

export function daysUntil(value: string): number {
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return 0;
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / 86400000);
}

export function isOverdue(item: HomeworkRow): boolean {
  return normalizedStatus(item) === 'PUBLISHED' && !!item.dueAt && daysUntil(item.dueAt) < 0;
}

export function isDueSoon(item: HomeworkRow): boolean {
  if (normalizedStatus(item) !== 'PUBLISHED' || !item.dueAt) return false;
  const days = daysUntil(item.dueAt);
  return days >= 0 && days <= 7;
}

export function statusLabel(item: HomeworkRow): string {
  if (isOverdue(item)) return 'Overdue';
  if (isDueSoon(item)) return 'Due soon';
  const status = normalizedStatus(item);
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function statusClass(item: HomeworkRow): string {
  if (isOverdue(item)) return 'overdue';
  if (isDueSoon(item)) return 'soon';
  const status = normalizedStatus(item);
  if (status === 'CLOSED') return 'closed';
  if (status === 'DRAFT') return 'draft';
  return 'published';
}

export function matchHomework(
  items: HomeworkRow[],
  opts: {
    q?: string;
    sectionId?: string;
    subjectKey?: string;
    status?: AssignmentFilter;
    subjectLabel?: (key: string | null | undefined) => string;
    sectionLabel?: (item: HomeworkRow) => string;
  },
): HomeworkRow[] {
  let rows = items;
  const q = (opts.q || '').trim().toLowerCase();
  const subjectLabel = opts.subjectLabel ?? ((key) => String(key || ''));
  const sectionLabel = opts.sectionLabel ?? ((item) => item.classSection || '');
  if (q) {
    rows = rows.filter(
      (item) =>
        String(item.title || '')
          .toLowerCase()
          .includes(q) ||
        String(item.description || '')
          .toLowerCase()
          .includes(q) ||
        sectionLabel(item).toLowerCase().includes(q) ||
        subjectLabel(item.subjectKey).toLowerCase().includes(q),
    );
  }
  if (opts.sectionId) {
    rows = rows.filter((item) => item.sectionId === opts.sectionId);
  }
  if (opts.subjectKey) {
    rows = rows.filter(
      (item) => subjectLabel(item.subjectKey) === subjectLabel(opts.subjectKey),
    );
  }
  if (opts.status === 'OVERDUE') {
    rows = rows.filter((item) => isOverdue(item));
  } else if (opts.status === 'DUE_SOON') {
    rows = rows.filter((item) => isDueSoon(item));
  } else if (opts.status) {
    rows = rows.filter((item) => normalizedStatus(item) === opts.status);
  }
  return rows;
}

export function submissionStatusLabel(status: string | null | undefined): string {
  const value = String(status || 'SUBMITTED').toUpperCase();
  return value.charAt(0) + value.slice(1).toLowerCase();
}
