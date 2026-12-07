import {
  addFirstSectionCtaLabel,
  aggregateEnrollmentStats,
  classHardDeleteBlockReason,
  classHardDeleteConfirmMessage,
  classSectionSummary,
  classShowsDirectEnrollmentEmptyState,
  directEnrollmentCopy,
  directEnrollmentHeadline,
  sectionHardDeleteBlockReason,
  sectionHardDeleteConfirmMessage,
  sectionsForClass,
  sectionStudentSummary,
  smartCreateFirstSectionError,
  studentMatchesClassName,
  studentMatchesSection,
  suggestedSectionLabel,
} from './academic-desk.util';

describe('academic-desk.util (CSR-1 / CSR-3 / CSR-6)', () => {
  it('CSR-6: Direct enrollment empty state when class has 0 sections', () => {
    expect(classShowsDirectEnrollmentEmptyState(0)).toBe(true);
    expect(classShowsDirectEnrollmentEmptyState(-1)).toBe(true);
    expect(classShowsDirectEnrollmentEmptyState(Number.NaN)).toBe(true);
    expect(classShowsDirectEnrollmentEmptyState(1)).toBe(false);
    expect(classShowsDirectEnrollmentEmptyState(3)).toBe(false);

    expect(directEnrollmentHeadline()).toBe('Direct class enrollment');
    expect(directEnrollmentCopy('Nursery')).toBe(
      'Students are enrolled directly into Nursery. Sections are optional and can be added later.',
    );
    expect(directEnrollmentCopy('Grade 1', 'Divisions')).toContain('Divisions are optional');
    expect(directEnrollmentCopy('')).toContain('this class');
    expect(addFirstSectionCtaLabel()).toBe('+ Add First Section');
    expect(addFirstSectionCtaLabel('Division')).toBe('+ Add First Division');
  });

  it('CSR-6: smart create requires first section name only when toggle is on for new class', () => {
    expect(smartCreateFirstSectionError(false, false, '')).toBe(null);
    expect(smartCreateFirstSectionError(true, true, '')).toBe(null);
    expect(smartCreateFirstSectionError(true, false, 'A')).toBe(null);
    expect(smartCreateFirstSectionError(true, false, '  ')).toContain('First section name');
    expect(smartCreateFirstSectionError(true, false, '')).toContain('Add first section now');
  });

  it('filters sections for a class id', () => {
    const rows = [
      { classId: 'c1', name: 'A' },
      { classId: 'c2', name: 'B' },
      { classId: 'c1', name: 'C' },
    ];
    expect(sectionsForClass(rows, 'c1').map((r: any) => r.name)).toEqual(['A', 'C']);
    expect(sectionsForClass(rows, null)).toEqual([]);
    expect(sectionsForClass([], 'c1')).toEqual([]);
  });

  it('summarizes section counts with optional student stats', () => {
    expect(classSectionSummary(0)).toBe('No sections');
    expect(classSectionSummary(1)).toBe('1 section');
    expect(classSectionSummary(3)).toBe('3 sections');
    expect(classSectionSummary(3, 85)).toBe('3 sections · 85 students');
    expect(classSectionSummary(0, 18)).toBe('No sections · 18 students');
    expect(classSectionSummary(1, 1)).toBe('1 section · 1 student');
  });

  it('shows capacity beside section student counts when set', () => {
    expect(sectionStudentSummary(30)).toBe('30 students');
    expect(sectionStudentSummary(1)).toBe('1 student');
    expect(sectionStudentSummary(30, 40)).toBe('30 / 40 students');
    expect(sectionStudentSummary(0, 25)).toBe('0 / 25 students');
  });

  it('builds default student labels', () => {
    expect(suggestedSectionLabel('Nursery', 'A')).toBe('Nursery-A');
    expect(suggestedSectionLabel('', 'A')).toBe('');
    expect(suggestedSectionLabel('Grade 1', '  ')).toBe('');
  });

  it('matches class-only labels via classApplied / classGrade (D5a)', () => {
    expect(studentMatchesClassName({ classApplied: 'Nursery' }, 'Nursery')).toBe(true);
    expect(studentMatchesClassName({ classSection: 'Grade 1' }, 'Grade 1')).toBe(true);
    expect(studentMatchesClassName({ classGrade: '1' }, 'Grade 1')).toBe(true);
    expect(studentMatchesClassName({ classGrade: 'Class 1' }, 'Grade 1')).toBe(true);
    expect(studentMatchesClassName({ classApplied: 'Grade 1-A' }, 'Grade 1')).toBe(true);
    expect(studentMatchesClassName({ classApplied: 'Grade 2' }, 'Grade 1')).toBe(false);
  });

  it('matches section labels via studentLabel and grade+sectionLetter', () => {
    const section = { id: 's1', classId: 'c1', name: 'A', studentLabel: 'Grade 1-A' };
    expect(studentMatchesSection({ classApplied: 'Grade 1-A' }, 'Grade 1', section)).toBe(true);
    expect(studentMatchesSection({ classSection: 'Grade 1 - A' }, 'Grade 1', section)).toBe(true);
    expect(
      studentMatchesSection(
        { classGrade: 'Grade 1', sectionLetter: 'A' },
        'Grade 1',
        section,
      ),
    ).toBe(true);
    expect(studentMatchesSection({ classApplied: 'Grade 1-B' }, 'Grade 1', section)).toBe(false);
  });

  it('aggregates per-class and per-section student counts without double-counting', () => {
    const classes = [
      { id: 'c1', name: 'Grade 1' },
      { id: 'cN', name: 'Nursery' },
    ];
    const sections = [
      { id: 's1a', classId: 'c1', name: 'A', studentLabel: 'Grade 1-A', capacity: 40 },
      { id: 's1b', classId: 'c1', name: 'B', studentLabel: 'Grade 1-B', capacity: null },
    ];
    const students = [
      { id: '1', classApplied: 'Grade 1-A' },
      { id: '2', classSection: 'Grade 1-A' },
      { id: '3', classApplied: 'Grade 1-B' },
      { id: '4', classApplied: 'Nursery' },
      { id: '5', classGrade: 'Grade 1', sectionLetter: 'A' },
      { id: '6', classApplied: 'Grade 2-A' },
    ];

    const stats = aggregateEnrollmentStats(classes, sections, students);
    expect(stats.bySectionId['s1a']).toBe(3);
    expect(stats.bySectionId['s1b']).toBe(1);
    expect(stats.byClassId['c1']).toBe(4);
    expect(stats.byClassId['cN']).toBe(1);
  });

  it('counts class-only enrollment when a class has no sections', () => {
    const stats = aggregateEnrollmentStats(
      [{ id: 'cN', name: 'Nursery' }],
      [],
      [
        { id: '1', classApplied: 'Nursery' },
        { id: '2', classGrade: 'Nursery' },
        { id: '3', classApplied: 'Grade 1' },
      ],
    );
    expect(stats.byClassId['cN']).toBe(2);
    expect(stats.bySectionId).toEqual({});
  });
});

describe('CSR-4 hard-delete desk messaging', () => {
  it('blocks class delete when sections or students remain', () => {
    expect(classHardDeleteBlockReason(1, 0)).toContain('sections');
    expect(classHardDeleteBlockReason(0, 2)).toContain('Deactivate');
    expect(classHardDeleteBlockReason(0, 0)).toBe(null);
  });

  it('blocks section delete when students remain and prefers deactivate copy', () => {
    expect(sectionHardDeleteBlockReason(3)).toContain('Deactivate');
    expect(sectionHardDeleteBlockReason(0)).toBe(null);
    expect(classHardDeleteConfirmMessage()).toContain('Prefer Deactivate');
    expect(sectionHardDeleteConfirmMessage()).toContain('timetable');
  });
});
