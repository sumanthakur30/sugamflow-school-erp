/** CSR-1/CSR-3/CSR-4/CSR-6 expandable Classes & Sections desk helpers (pure). */

import { academicClassKey } from '../../shared/academic/academic-class-order';

/**
 * CSR-1 / CSR-6 — class card uses the Direct enrollment empty state when it has 0 sections.
 * (Inactive-only children still render as a section list; this predicate is count-based.)
 */
export function classShowsDirectEnrollmentEmptyState(sectionCount: number): boolean {
  const n = Number(sectionCount);
  return !Number.isFinite(n) || n <= 0;
}

/** Headline for the Direct enrollment empty state on an expanded class card. */
export function directEnrollmentHeadline(): string {
  return 'Direct class enrollment';
}

/**
 * Supporting copy for Direct enrollment empty state.
 * `sectionNounPlural` comes from terminology (e.g. Sections / Divisions).
 */
export function directEnrollmentCopy(
  className: string | null | undefined,
  sectionNounPlural = 'Sections',
): string {
  const name = String(className || '').trim() || 'this class';
  const sections = String(sectionNounPlural || 'Sections').trim() || 'Sections';
  return `Students are enrolled directly into ${name}. ${sections} are optional and can be added later.`;
}

/** Primary CTA under Direct enrollment empty state (CSR-1 / D3a ops desks reuse “Add First …”). */
export function addFirstSectionCtaLabel(sectionNoun = 'Section'): string {
  const noun = String(sectionNoun || 'Section').trim() || 'Section';
  return `+ Add First ${noun}`;
}

/**
 * Smart create (S2): when “Add first section now” is on for a new class, name is required.
 * Returns an error string or null when valid.
 */
export function smartCreateFirstSectionError(
  addFirstSectionNow: boolean,
  editingClass: boolean,
  firstSectionName: string | null | undefined,
): string | null {
  if (!addFirstSectionNow || editingClass) return null;
  if (String(firstSectionName || '').trim()) return null;
  return 'First section name is required when "Add first section now" is on';
}

/** Confirm copy for hard delete — prefer Deactivate when dependents may exist (D4a). */
export function classHardDeleteConfirmMessage(): string {
  return (
    'Hard delete removes this class permanently. Prefer Deactivate to keep history. ' +
    'Continue only when the class has no sections and no enrolled students.'
  );
}

export function sectionHardDeleteConfirmMessage(): string {
  return (
    'Hard delete removes this section permanently. Prefer Deactivate if students, timetable, ' +
    'attendance, or exams reference it. Empty unused sections also drop teaching assignments.'
  );
}

/** FE pre-check using CSR-3 enrollment stats (BE still enforces). */
export function classHardDeleteBlockReason(
  sectionCount: number,
  studentCount: number | null | undefined,
): string | null {
  if (sectionCount > 0) {
    return 'Remove or deactivate the sections under this class first.';
  }
  const n =
    studentCount == null || Number.isNaN(Number(studentCount))
      ? 0
      : Math.max(0, Math.floor(Number(studentCount)));
  if (n > 0) {
    return 'Cannot delete this class: enrolled students still reference it. Deactivate it instead.';
  }
  return null;
}

export function sectionHardDeleteBlockReason(
  studentCount: number | null | undefined,
): string | null {
  const n =
    studentCount == null || Number.isNaN(Number(studentCount))
      ? 0
      : Math.max(0, Math.floor(Number(studentCount)));
  if (n > 0) {
    return 'Cannot delete this section: enrolled students still reference it. Deactivate it instead.';
  }
  return null;
}

export function sectionsForClass(
  allSections: Array<{ classId?: string | null }> | null | undefined,
  classId: string | null | undefined,
): Array<{ classId?: string | null }> {
  if (!classId || !allSections?.length) return [];
  const id = String(classId);
  return allSections.filter((row) => String(row?.classId || '') === id);
}

/** Section count line for a class card (CSR-3 adds student counts). */
export function classSectionSummary(sectionCount: number, studentCount?: number | null): string {
  const sections =
    sectionCount <= 0 ? 'No sections' : sectionCount === 1 ? '1 section' : `${sectionCount} sections`;
  if (studentCount == null || Number.isNaN(Number(studentCount))) {
    return sections;
  }
  const n = Math.max(0, Math.floor(Number(studentCount)));
  return `${sections} · ${n} student${n === 1 ? '' : 's'}`;
}

/** Per-section student line; capacity beside count when set (S3). */
export function sectionStudentSummary(
  studentCount: number | null | undefined,
  capacity?: number | null,
): string {
  const n =
    studentCount == null || Number.isNaN(Number(studentCount))
      ? 0
      : Math.max(0, Math.floor(Number(studentCount)));
  if (capacity == null || Number.isNaN(Number(capacity))) {
    return `${n} student${n === 1 ? '' : 's'}`;
  }
  const cap = Math.max(0, Math.floor(Number(capacity)));
  return `${n} / ${cap} students`;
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

export interface DeskStudentLabelRow {
  id?: string | null;
  classSection?: string | null;
  classApplied?: string | null;
  classGrade?: string | null;
  sectionLetter?: string | null;
  section?: string | null;
}

export interface DeskClassLike {
  id?: string | null;
  name?: string | null;
}

export interface DeskSectionLike {
  id?: string | null;
  classId?: string | null;
  name?: string | null;
  studentLabel?: string | null;
  capacity?: number | null;
}

export interface DeskEnrollmentStats {
  /** student counts keyed by class id */
  byClassId: Record<string, number>;
  /** student counts keyed by section id */
  bySectionId: Record<string, number>;
}

function normLabel(value: string | null | undefined): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function compactLabel(value: string | null | undefined): string {
  return normLabel(value).replace(/[\s._-]+/g, '');
}

function primaryEnrollmentLabel(row: DeskStudentLabelRow): string {
  return String(row.classSection || row.classApplied || '').trim();
}

function studentSectionToken(row: DeskStudentLabelRow): string {
  return String(row.sectionLetter || row.section || '').trim();
}

function classPartOfLabel(label: string): string {
  const raw = String(label || '').trim();
  if (!raw) return '';
  const spaced = raw.toLowerCase().lastIndexOf(' - ');
  if (spaced > 0) return raw.slice(0, spaced).trim();
  const dash = raw.lastIndexOf('-');
  if (dash > 0) return raw.slice(0, dash).trim();
  return raw;
}

function sameClassIdentity(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = String(a || '').trim();
  const right = String(b || '').trim();
  if (!left || !right) return false;
  if (normLabel(left) === normLabel(right)) return true;
  const leftKey = academicClassKey(left);
  const rightKey = academicClassKey(right);
  return !!leftKey && !!rightKey && leftKey === rightKey;
}

/** True when stored classGrade / classApplied / classSection refers to this academic class. */
export function studentMatchesClassName(
  row: DeskStudentLabelRow,
  className: string | null | undefined,
): boolean {
  const target = String(className || '').trim();
  if (!target) return false;
  const grade = String(row.classGrade || '').trim();
  if (grade && sameClassIdentity(grade, target)) return true;
  const primary = primaryEnrollmentLabel(row);
  if (!primary) return false;
  if (sameClassIdentity(primary, target)) return true;
  return sameClassIdentity(classPartOfLabel(primary), target);
}

/** Label match for a section (studentLabel preferred; composed class-section fallback). */
export function studentMatchesSection(
  row: DeskStudentLabelRow,
  className: string | null | undefined,
  section: DeskSectionLike | null | undefined,
): boolean {
  if (!section) return false;
  const sectionName = String(section.name || '').trim();
  const studentLabel = String(section.studentLabel || '').trim();
  const primary = primaryEnrollmentLabel(row);
  const composed = suggestedSectionLabel(className, sectionName);

  if (studentLabel && primary && compactLabel(primary) === compactLabel(studentLabel)) {
    return true;
  }
  if (composed && primary && compactLabel(primary) === compactLabel(composed)) {
    return true;
  }

  const token = studentSectionToken(row);
  if (!sectionName || !token || normLabel(token) !== normLabel(sectionName)) {
    return false;
  }
  return studentMatchesClassName(row, className);
}

function isClassOnlyStudent(row: DeskStudentLabelRow, className: string | null | undefined): boolean {
  if (!studentMatchesClassName(row, className)) return false;
  if (studentSectionToken(row)) return false;
  const primary = primaryEnrollmentLabel(row);
  if (!primary) return true; // classGrade alone
  // Bare class label (no section suffix).
  return compactLabel(primary) === compactLabel(className) || compactLabel(primary) === compactLabel(classPartOfLabel(primary));
}

/**
 * Aggregate directory rows onto academic class/section ids via label match (D5a).
 * Class totals = unique students matched to any of its sections or class-only enrollment.
 */
export function aggregateEnrollmentStats(
  classes: DeskClassLike[] | null | undefined,
  sections: DeskSectionLike[] | null | undefined,
  students: DeskStudentLabelRow[] | null | undefined,
): DeskEnrollmentStats {
  const byClassId: Record<string, number> = {};
  const bySectionId: Record<string, number> = {};
  const classRows = classes || [];
  const sectionRows = sections || [];
  const studentRows = students || [];

  for (const cls of classRows) {
    const classId = cls?.id != null ? String(cls.id) : '';
    if (classId) byClassId[classId] = 0;
  }
  for (const sec of sectionRows) {
    const sectionId = sec?.id != null ? String(sec.id) : '';
    if (sectionId) bySectionId[sectionId] = 0;
  }

  const classById = new Map(
    classRows.filter((row) => row?.id != null).map((row) => [String(row.id), row] as const),
  );

  for (const student of studentRows) {
    const matchedSectionIds = new Set<string>();
    const matchedClassIds = new Set<string>();

    for (const section of sectionRows) {
      const sectionId = section?.id != null ? String(section.id) : '';
      if (!sectionId) continue;
      const parent = classById.get(String(section.classId || ''));
      const className = parent?.name || '';
      if (!studentMatchesSection(student, className, section)) continue;
      matchedSectionIds.add(sectionId);
      if (parent?.id != null) matchedClassIds.add(String(parent.id));
    }

    for (const cls of classRows) {
      const classId = cls?.id != null ? String(cls.id) : '';
      if (!classId || matchedClassIds.has(classId)) continue;
      if (isClassOnlyStudent(student, cls.name)) {
        matchedClassIds.add(classId);
      }
    }

    for (const sectionId of matchedSectionIds) {
      bySectionId[sectionId] = (bySectionId[sectionId] || 0) + 1;
    }
    for (const classId of matchedClassIds) {
      byClassId[classId] = (byClassId[classId] || 0) + 1;
    }
  }

  return { byClassId, bySectionId };
}
