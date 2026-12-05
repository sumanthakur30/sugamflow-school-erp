/** In-page Exams desk tabs (Date sheets / Class marks / Individual). */
export type ExamListTab = 'sheets' | 'class' | 'student';

const TABS: ExamListTab[] = ['sheets', 'class', 'student'];

/** Parse `?tab=` for deep-links (e.g. Result approvals → Individual). */
export function parseExamListTab(raw: string | null | undefined): ExamListTab | null {
  if (!raw) {
    return null;
  }
  const value = raw.trim().toLowerCase();
  return (TABS as string[]).includes(value) ? (value as ExamListTab) : null;
}
