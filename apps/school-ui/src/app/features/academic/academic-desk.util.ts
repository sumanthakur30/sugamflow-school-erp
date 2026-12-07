/** CSR-1 expandable Classes & Sections desk helpers (pure). */

export function sectionsForClass(
  allSections: Array<{ classId?: string | null }> | null | undefined,
  classId: string | null | undefined,
): Array<{ classId?: string | null }> {
  if (!classId || !allSections?.length) return [];
  const id = String(classId);
  return allSections.filter((row) => String(row?.classId || '') === id);
}

/** Section count line for a class card (no student counts until CSR-3). */
export function classSectionSummary(sectionCount: number): string {
  if (sectionCount <= 0) return 'No sections';
  if (sectionCount === 1) return '1 section';
  return `${sectionCount} sections`;
}

export function suggestedSectionLabel(
  className: string | null | undefined,
  sectionName: string | null | undefined,
): string {
  const cls = String(className || '').trim();
  const sec = String(sectionName || '').trim();
  if (!cls || !sec) return '';
  return `${cls}-${sec}`;
}
