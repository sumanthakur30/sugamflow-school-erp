import { academicClassKey, academicClassSequence } from './academic-class-order';

/** Minimal academic section/class shapes used by class pickers. */
export interface AcademicSectionLike {
  name?: string | null;
  studentLabel?: string | null;
  classId?: string | null;
  status?: string | null;
}

/**
 * Parse "Grade 5-B" / "Class 7-A" / "7-A" style labels into grade + section letter.
 * Accepts Grade/Class/Std/Standard/Division prefixes.
 */
export function parseClassLabel(label: string): { grade: string; section: string } | null {
  const m = String(label || '').match(
    /^(?:(?:grade|class|std|standard|division)\s*)?(\d{1,2})\s*[-–]?\s*([A-Za-z])$/i,
  );
  if (!m) return null;
  const grade = String(Number(m[1]));
  if (Number(grade) < 1 || Number(grade) > 12) return null;
  return { grade, section: m[2].toUpperCase() };
}

export interface AcademicClassChoiceLike {
  id?: string | null;
  name?: string | null;
  sequenceNo?: number | null;
  status?: string | null;
}

/**
 * Grade/level numbers for admission/student class pickers.
 * Sourced only from persisted academic classes + section labels — no static 1–10 seed (TERM-6).
 */
export function gradeChoicesFromAcademic(
  sections: AcademicSectionLike[] | null | undefined,
  classes: AcademicClassChoiceLike[] | null | undefined = [],
): string[] {
  const grades = new Set<string>();
  for (const row of classes || []) {
    const name = String(row?.name || '').trim();
    if (!name) continue;
    const key = academicClassKey(name);
    const numbered = /^class:(\d{1,2})$/.exec(key);
    if (numbered) grades.add(numbered[1]);
  }
  for (const section of sections || []) {
    const label = String(section?.studentLabel || section?.name || '').trim();
    const parsed = parseClassLabel(label);
    if (parsed) grades.add(parsed.grade);
  }
  return [...grades].sort(
    (a, b) =>
      academicClassSequence(`Class ${a}`, Number(a) || 0) -
        academicClassSequence(`Class ${b}`, Number(b) || 0) ||
      Number(a) - Number(b),
  );
}

/**
 * Section letters for pickers. From academic section names / studentLabels only —
 * no static A–F seed (TERM-6 / audit P1 #6).
 */
export function sectionLetterChoicesFromAcademic(
  sections: AcademicSectionLike[] | null | undefined,
): string[] {
  const letters = new Set<string>();
  for (const section of sections || []) {
    const label = String(section?.studentLabel || '').trim();
    const parsed = parseClassLabel(label);
    if (parsed) letters.add(parsed.section);
    const sectionName = String(section?.name || '')
      .trim()
      .toUpperCase();
    if (/^[A-Z]$/.test(sectionName)) {
      letters.add(sectionName);
    }
  }
  return [...letters].sort((a, b) => a.localeCompare(b));
}

/** Student/section labels for filters (online classes, calendar) from academic API. */
export function sectionFilterLabelsFromAcademic(
  sections: AcademicSectionLike[] | null | undefined,
  classes: AcademicClassChoiceLike[] | null | undefined = [],
): string[] {
  const classById = new Map(
    (classes || [])
      .filter((row) => row?.id && String(row.name || '').trim())
      .map((row) => [String(row.id), String(row.name).trim()] as const),
  );
  const labels = new Set<string>();
  for (const section of sections || []) {
    const studentLabel = String(section?.studentLabel || '').trim();
    if (studentLabel) {
      labels.add(studentLabel);
      continue;
    }
    const parentName = section?.classId ? classById.get(String(section.classId)) : undefined;
    const name = String(section?.name || '').trim();
    if (parentName && name) labels.add(`${parentName}-${name}`);
    else if (parentName) labels.add(parentName);
    else if (name) labels.add(name);
  }
  for (const row of classes || []) {
    const name = String(row?.name || '').trim();
    if (name) labels.add(name);
  }
  return [...labels].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/**
 * Scenario C — teacher Exam class dropdown ⊆ assigned class ids.
 * Admin / non-teacher sees the full active set.
 */
export function teacherScopedClasses<T extends { id: string }>(
  activeClasses: T[],
  sections: Array<{ id: string; classId: string }>,
  opts: { isTeacher: boolean; sectionIds?: string[] | null },
): T[] {
  if (!opts.isTeacher || !opts.sectionIds) return activeClasses;
  const allowed = new Set(opts.sectionIds);
  const classIds = new Set(sections.filter((s) => allowed.has(s.id)).map((s) => s.classId));
  return activeClasses.filter((c) => classIds.has(c.id));
}
