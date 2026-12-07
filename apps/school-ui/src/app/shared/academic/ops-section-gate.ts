import { isActiveAcademicStatus } from './academic-class-order';

/**
 * CSR-5 / D3a — Attendance, Exam, and Timetable require a real section UUID
 * (`section_id NOT NULL`). Class-only enrollment is fine for admission/students/fees,
 * but these ops desks gate until ≥1 section exists. No nullable section_id schema fork.
 */
export const OPS_SECTION_GATE_ROUTE = '/admin/academic';

export type OpsSectionGateDesk = 'attendance' | 'exam' | 'timetable';

export function opsSectionGateCtaLabel(sectionNoun = 'Section'): string {
  const noun = String(sectionNoun || 'Section').trim() || 'Section';
  return `Add First ${noun}`;
}

/** Campus-wide: ops desks have nothing to pick when no sections exist. */
export function campusNeedsOpsSectionGate(
  sections: Array<unknown> | null | undefined,
): boolean {
  return !(sections || []).length;
}

/**
 * Selected class has zero ACTIVE sections — picker is empty; show Add First Section CTA.
 * Inactive-only children still count as “no operable section” for D3a.
 */
export function selectedClassNeedsOpsSectionGate(
  classId: string | null | undefined,
  sections: Array<{ classId?: string | null; status?: string | null }> | null | undefined,
): boolean {
  const id = String(classId || '').trim();
  if (!id) return false;
  return !(sections || []).some(
    (row) => String(row?.classId || '') === id && isActiveAcademicStatus(row?.status),
  );
}

/** True when ACTIVE classes exist but the campus has no ACTIVE sections. */
export function classesWithoutSectionsNeedOpsGate(
  classes: ReadonlyArray<{ status?: string | null }> | null | undefined,
  sections: ReadonlyArray<{ status?: string | null }> | null | undefined,
): boolean {
  const activeClasses = (classes || []).filter((row) => isActiveAcademicStatus(row?.status));
  if (!activeClasses.length) return false;
  const activeSections = (sections || []).filter((row) => isActiveAcademicStatus(row?.status));
  return !activeSections.length;
}

export function opsSectionGateMessage(input: {
  desk: OpsSectionGateDesk;
  mode?: 'campus' | 'class';
  classNoun?: string;
  sectionNoun?: string;
}): string {
  const classNoun = String(input.classNoun || 'class').trim().toLowerCase() || 'class';
  const sectionNoun = String(input.sectionNoun || 'section').trim().toLowerCase() || 'section';
  const deskLabel =
    input.desk === 'attendance' ? 'Attendance' : input.desk === 'exam' ? 'Exam marks' : 'Timetable';
  const verb = input.desk === 'exam' ? 'require' : 'requires';
  if (input.mode === 'class') {
    return `This ${classNoun} has no active ${sectionNoun}s yet. ${deskLabel} ${verb} a ${sectionNoun}.`;
  }
  return `${deskLabel} ${verb} a ${sectionNoun}. Add a first ${sectionNoun} in Class & Section Management.`;
}
