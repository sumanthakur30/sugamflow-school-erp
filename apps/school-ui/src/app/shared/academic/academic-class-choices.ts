import {
  academicClassKey,
  academicClassSequence,
  activeClassesInOrder,
  isActiveAcademicStatus,
} from './academic-class-order';

/** Minimal academic section/class shapes used by class pickers. */
export interface AcademicSectionLike {
  id?: string | null;
  name?: string | null;
  studentLabel?: string | null;
  classId?: string | null;
  status?: string | null;
}

/** Active class row for dependent Class → Section dropdowns. */
export interface AcademicClassOption {
  id: string;
  name: string;
  sequenceNo?: number;
}

/** Section row scoped under a class for admission / student pickers. */
export interface AcademicSectionOption {
  id: string;
  name: string;
  classId: string;
  studentLabel: string;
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
    if (!isActiveAcademicStatus(row?.status)) continue;
    const name = String(row?.name || '').trim();
    if (!name) continue;
    const key = academicClassKey(name);
    const numbered = /^class:(\d{1,2})$/.exec(key);
    if (numbered) grades.add(numbered[1]);
  }
  const activeClassIds = new Set(
    (classes || [])
      .filter((row) => isActiveAcademicStatus(row?.status) && row?.id)
      .map((row) => String(row.id)),
  );
  for (const section of sections || []) {
    if (!isActiveAcademicStatus(section?.status)) continue;
    if (section?.classId && classes?.length && !activeClassIds.has(String(section.classId))) {
      continue;
    }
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
    if (!isActiveAcademicStatus(section?.status)) continue;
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
      .filter((row) => isActiveAcademicStatus(row?.status) && row?.id && String(row.name || '').trim())
      .map((row) => [String(row.id), String(row.name).trim()] as const),
  );
  const labels = new Set<string>();
  for (const section of sections || []) {
    if (!isActiveAcademicStatus(section?.status)) continue;
    if (section?.classId && classes?.length && !classById.has(String(section.classId))) {
      continue;
    }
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
    if (!isActiveAcademicStatus(row?.status)) continue;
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

/**
 * All configured active classes for Class Applied dropdowns (Nursery/LKG/UKG/1–12/custom).
 * Uses persisted academic classes only — no hardcoded ladder fill (TERM-6).
 */
export function classOptionsFromAcademic(
  classes: AcademicClassChoiceLike[] | null | undefined,
): AcademicClassOption[] {
  // Narrow API nulls → undefined so rows match AcademicClassLike for activeClassesInOrder.
  const normalized = (classes || []).map((row) => ({
    id: row?.id == null ? undefined : String(row.id),
    name: row?.name == null ? undefined : String(row.name),
    sequenceNo: row?.sequenceNo == null ? undefined : Number(row.sequenceNo),
    status: row?.status == null ? undefined : String(row.status),
  }));
  return activeClassesInOrder(normalized).map((row) => ({
    id: String(row.id),
    name: String(row.name).trim(),
    sequenceNo: Number(row.sequenceNo) || 0,
  }));
}

/**
 * Sections belonging to one class (by classId). Falls back to studentLabel / name parsing
 * when classId is missing so older rows still appear under a matching class name.
 */
export function sectionOptionsForClass(
  sections: AcademicSectionLike[] | null | undefined,
  classes: AcademicClassChoiceLike[] | null | undefined,
  selectedClassName: string | null | undefined,
): AcademicSectionOption[] {
  const className = String(selectedClassName || '').trim();
  if (!className) return [];
  const classRow = (classes || []).find(
    (row) => String(row?.name || '').trim().toLowerCase() === className.toLowerCase(),
  );
  // Deactivated class → no section options (CSM-4 / D4).
  if (classRow && !isActiveAcademicStatus(classRow.status)) {
    return [];
  }
  const classId = classRow?.id ? String(classRow.id) : '';
  const classKey = academicClassKey(className);
  const out: AcademicSectionOption[] = [];
  const seen = new Set<string>();

  for (const section of sections || []) {
    if (!isActiveAcademicStatus(section?.status)) continue;
    const name = String(section?.name || '').trim();
    if (!name) continue;
    const sectionClassId = section?.classId ? String(section.classId) : '';
    const studentLabel = String(section?.studentLabel || '').trim();
    let matches = false;
    if (classId && sectionClassId) {
      matches = sectionClassId === classId;
    } else if (studentLabel) {
      const parsed = parseClassLabel(studentLabel);
      if (parsed && /^class:(\d{1,2})$/.exec(classKey)?.[1] === parsed.grade) {
        matches = true;
      } else if (studentLabel.toLowerCase().startsWith(`${className.toLowerCase()}-`)) {
        matches = true;
      }
    }
    if (!matches && !sectionClassId && !studentLabel && classId) {
      // Orphan section without classId — skip rather than pollute every class.
      matches = false;
    }
    if (!matches) continue;
    const key = `${sectionClassId || classId}|${name.toUpperCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: section?.id ? String(section.id) : key,
      name,
      classId: sectionClassId || classId,
      studentLabel: studentLabel || `${className}-${name}`,
    });
  }

  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * D2a — section is required for Admission / Add Student when the selected class
 * has ≥1 ACTIVE section (and the class field itself is mandatory at the call site).
 * Zero ACTIVE sections → class-only enrollment is allowed.
 */
export function sectionRequiredForClassEnrollment(
  sections: AcademicSectionLike[] | null | undefined,
  classes: AcademicClassChoiceLike[] | null | undefined,
  selectedClassName: string | null | undefined,
): boolean {
  return sectionOptionsForClass(sections, classes, selectedClassName).length > 0;
}

/**
 * Applied class label for admission / student answers.
 * Prefer academic studentLabel so records match teacher scope / section chrome.
 * Number-only grade parts keep the legacy `${noun} N-S` format for older apps.
 *
 * When `allowClassOnly` is true and section is empty (D2a — 0 ACTIVE sections),
 * returns the class name alone so the student enrolls directly into the class.
 */
export function appliedClassSectionLabel(
  className: string,
  sectionName: string,
  opts?: { studentLabel?: string | null; classNoun?: string; allowClassOnly?: boolean },
): string {
  const klass = String(className || '').trim();
  const section = String(sectionName || '').trim();
  if (!klass) return '';
  if (!section) {
    return opts?.allowClassOnly ? klass : '';
  }
  const studentLabel = String(opts?.studentLabel || '').trim();
  if (studentLabel) return studentLabel;
  if (/^\d{1,2}$/.test(klass)) {
    const n = Number(klass);
    if (n >= 1 && n <= 12) {
      const noun = String(opts?.classNoun || 'Grade').trim() || 'Grade';
      return `${noun} ${klass}-${section}`;
    }
  }
  return `${klass}-${section}`;
}

/**
 * D2a enrollment validation for Class Applied / Add Student pickers.
 * Returns field errors only — callers merge into their form error maps.
 */
export function validateClassSectionEnrollment(input: {
  className: string;
  sectionName: string;
  classMandatory: boolean;
  sections: AcademicSectionLike[] | null | undefined;
  classes: AcademicClassChoiceLike[] | null | undefined;
  classNoun?: string;
  sectionNoun?: string;
}): { classError?: string; sectionError?: string } {
  const className = String(input.className || '').trim();
  const sectionName = String(input.sectionName || '').trim();
  const classNoun = String(input.classNoun || 'Class').trim() || 'Class';
  const sectionNoun = String(input.sectionNoun || 'Section').trim() || 'Section';
  if (!input.classMandatory) {
    return {};
  }
  if (!className) {
    return { classError: `Select ${classNoun} is required` };
  }
  if (!sectionRequiredForClassEnrollment(input.sections, input.classes, className)) {
    return {};
  }
  if (!sectionName) {
    return { sectionError: `Select ${sectionNoun} is required` };
  }
  return {};
}

/**
 * CSR-2 / CSR-6 — help copy when a selected class has 0 ACTIVE sections (direct enrollment).
 * Nouns are lowercased for inline form help.
 */
export function classOnlyEnrollmentHelp(
  classNoun = 'class',
  sectionNoun = 'section',
): string {
  const c = String(classNoun || 'class').trim().toLowerCase() || 'class';
  const s = String(sectionNoun || 'section').trim().toLowerCase() || 'section';
  return `This ${c} has no active ${s}s — the student enrolls directly into the ${c}.`;
}

/**
 * CSM-4 — after campus/session reload, drop Class Applied parts that are no longer ACTIVE
 * (deactivated class hides entirely; deactivated section clears the section letter only).
 */
export function reconcileAdmissionClassPicker(input: {
  classGrade: string;
  sectionLetter: string;
  classes: AcademicClassOption[] | null | undefined;
  sections: AcademicSectionLike[] | null | undefined;
}): { classGrade: string; sectionLetter: string; changed: boolean } {
  const classGrade = String(input.classGrade || '').trim();
  const sectionLetter = String(input.sectionLetter || '').trim();
  const classes = input.classes || [];
  if (!classGrade) {
    const cleared = !!sectionLetter;
    return { classGrade: '', sectionLetter: '', changed: cleared };
  }
  const classExists = classes.some(
    (row) => row.name.toLowerCase() === classGrade.toLowerCase(),
  );
  if (!classExists) {
    return { classGrade: '', sectionLetter: '', changed: true };
  }
  if (!sectionLetter) {
    return { classGrade, sectionLetter: '', changed: false };
  }
  const sections = sectionOptionsForClass(input.sections, classes, classGrade);
  const sectionExists = sections.some(
    (row) => row.name.toLowerCase() === sectionLetter.toLowerCase(),
  );
  if (!sectionExists) {
    return { classGrade, sectionLetter: '', changed: true };
  }
  return { classGrade, sectionLetter, changed: false };
}

/** Resolve a stored grade/classApplied value to a class option name when possible. */
export function resolveClassOptionName(
  classes: AcademicClassOption[] | null | undefined,
  gradeOrName: string,
  classApplied = '',
): string {
  const raw = String(gradeOrName || '').trim();
  const applied = String(classApplied || '').trim();
  const list = classes || [];
  if (!list.length) return raw;

  if (raw) {
    const exact = list.find((row) => row.name.toLowerCase() === raw.toLowerCase());
    if (exact) return exact.name;
  }

  const parsed = parseClassLabel(applied) || (/^\d{1,2}$/.test(raw) ? { grade: String(Number(raw)), section: '' } : null);
  if (parsed?.grade) {
    const byNumber = list.find((row) => {
      const key = academicClassKey(row.name);
      return key === `class:${parsed.grade}`;
    });
    if (byNumber) return byNumber.name;
  }

  if (applied) {
    const exactApplied = list.find((row) => row.name.toLowerCase() === applied.toLowerCase());
    if (exactApplied) return exactApplied.name;
    const byPrefix = list.find((row) => applied.toLowerCase().startsWith(`${row.name.toLowerCase()}-`));
    if (byPrefix) return byPrefix.name;
  }

  return raw;
}
