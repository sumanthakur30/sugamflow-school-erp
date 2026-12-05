/** Apr→Mar academic year month chips (1=Jan … 12=Dec). */
export const SCHOOL_MONTH_CHIPS: { month: number; label: string }[] = [
  { month: 4, label: 'Apr' },
  { month: 5, label: 'May' },
  { month: 6, label: 'Jun' },
  { month: 7, label: 'Jul' },
  { month: 8, label: 'Aug' },
  { month: 9, label: 'Sep' },
  { month: 10, label: 'Oct' },
  { month: 11, label: 'Nov' },
  { month: 12, label: 'Dec' },
  { month: 1, label: 'Jan' },
  { month: 2, label: 'Feb' },
  { month: 3, label: 'Mar' },
];

export const DEFAULT_SCHOOL_MONTHS = SCHOOL_MONTH_CHIPS.map((c) => c.month);

export type SchoolProfileForm = {
  schoolName: string;
  schoolTagline: string;
  headerTagline: string;
  shortSmsName: string;
  schoolCode: string;
  boardCode: string;
  affiliationNumber: string;
  udisePlus: string;
  principalName: string;
  principalMobile: string;
  whatsappNumber: string;
  schoolPhone: string;
  schoolEmail: string;
  websiteUrl: string;
  sessionKey: string;
  schoolMonths: number[];
  sessionStartMonth: number;
  sessionStartDate: string;
  sessionEndDate: string;
};

export function blankSchoolProfile(): SchoolProfileForm {
  return {
    schoolName: '',
    schoolTagline: '',
    headerTagline: '',
    shortSmsName: '',
    schoolCode: '',
    boardCode: 'CBSE',
    affiliationNumber: '',
    udisePlus: '',
    principalName: '',
    principalMobile: '',
    whatsappNumber: '',
    schoolPhone: '',
    schoolEmail: '',
    websiteUrl: '',
    sessionKey: '',
    schoolMonths: [...DEFAULT_SCHOOL_MONTHS],
    sessionStartMonth: 4,
    sessionStartDate: '',
    sessionEndDate: '',
  };
}

export function normalizeSchoolMonths(raw: unknown): number[] {
  if (!Array.isArray(raw) || !raw.length) {
    return [...DEFAULT_SCHOOL_MONTHS];
  }
  const out: number[] = [];
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 1 && n <= 12 && !out.includes(n)) {
      out.push(n);
    }
  }
  return out.length ? out : [...DEFAULT_SCHOOL_MONTHS];
}

/** Prefer chip order Apr→Mar when sorting for display / start month. */
export function orderedSchoolMonths(months: number[]): number[] {
  const set = new Set(normalizeSchoolMonths(months));
  return SCHOOL_MONTH_CHIPS.map((c) => c.month).filter((m) => set.has(m));
}

export function sessionStartYear(sessionKey: string): number | null {
  const m = String(sessionKey || '').match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

export function lastDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Derive ISO start/end from school months + session key year (first chip year = startYear).
 * Months before the start month belong to startYear+1.
 */
export function deriveSessionRange(
  sessionKey: string,
  months: number[],
): { startDate: string; endDate: string; sessionStartMonth: number } | null {
  const startYear = sessionStartYear(sessionKey);
  const ordered = orderedSchoolMonths(months);
  if (!startYear || !ordered.length) {
    return null;
  }
  const startMonth = ordered[0];
  const endMonth = ordered[ordered.length - 1];
  const endYear = endMonth < startMonth ? startYear + 1 : startYear;
  const startDate = `${startYear}-${String(startMonth).padStart(2, '0')}-01`;
  const endDay = lastDayOfMonth(endYear, endMonth);
  const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
  return { startDate, endDate, sessionStartMonth: startMonth };
}

export function formatSessionRangeLabel(startDate: string, endDate: string): string {
  if (!startDate || !endDate) {
    return '';
  }
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) {
      return iso;
    }
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
  };
  return `Session range: ${fmt(startDate)} - ${fmt(endDate)}`;
}
