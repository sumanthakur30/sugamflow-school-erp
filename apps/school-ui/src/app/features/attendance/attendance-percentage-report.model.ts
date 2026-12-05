export interface AttendancePercentageRow {
  studentId?: string | null;
  admissionNo?: string | null;
  studentName?: string | null;
  presentDays?: number | null;
  workingDays?: number | null;
  percentage?: number | null;
}

export interface AttendancePercentageSummary {
  sectionId?: string;
  from?: string;
  to?: string;
  students?: AttendancePercentageRow[];
}

/** Sort low → high so shortfall students surface first; nulls last. */
export function sortPercentageRows(rows: AttendancePercentageRow[]): AttendancePercentageRow[] {
  return [...rows].sort((a, b) => {
    const pa = a.percentage;
    const pb = b.percentage;
    if (pa == null && pb == null) {
      return String(a.studentName || a.admissionNo || '').localeCompare(
        String(b.studentName || b.admissionNo || ''),
      );
    }
    if (pa == null) return 1;
    if (pb == null) return -1;
    if (pa !== pb) return pa - pb;
    return String(a.studentName || a.admissionNo || '').localeCompare(
      String(b.studentName || b.admissionNo || ''),
    );
  });
}

export function formatPercentage(value: number | null | undefined): string {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return `${Number(value).toFixed(1)}%`;
}
