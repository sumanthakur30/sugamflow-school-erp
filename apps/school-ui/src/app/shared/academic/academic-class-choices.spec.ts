import {
  gradeChoicesFromAcademic,
  parseClassLabel,
  sectionFilterLabelsFromAcademic,
  sectionLetterChoicesFromAcademic,
  teacherScopedClasses,
} from './academic-class-choices';
import { activeClassesInOrder } from './academic-class-order';

describe('academic-class-choices (TERM-6 / Scenarios A–C)', () => {
  it('Scenario A: full ladder numbers come from academic classes, not a static 1–10 seed', () => {
    const classes = Array.from({ length: 12 }, (_, i) => ({
      id: `c${i + 1}`,
      name: `Grade ${i + 1}`,
      sequenceNo: i + 1,
      status: 'ACTIVE',
    }));
    const grades = gradeChoicesFromAcademic(
      [{ studentLabel: 'Grade 1-A', name: 'A' }, { studentLabel: 'Grade 12-B', name: 'B' }],
      classes,
    );
    expect(grades).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(sectionLetterChoicesFromAcademic([{ studentLabel: 'Grade 1-A', name: 'A' }, { name: 'B' }])).toEqual([
      'A',
      'B',
    ]);
  });

  it('Scenario B: intentionally missing Grade 5 stays absent (no hardcoded fill)', () => {
    const classes = [
      { id: '1', name: 'Grade 1', sequenceNo: 1, status: 'ACTIVE' },
      { id: '4', name: 'Grade 4', sequenceNo: 4, status: 'ACTIVE' },
      { id: '6', name: 'Grade 6', sequenceNo: 6, status: 'ACTIVE' },
    ];
    const grades = gradeChoicesFromAcademic([], classes);
    expect(grades).toEqual(['1', '4', '6']);
    expect(grades).not.toContain('5');
    expect(gradeChoicesFromAcademic([], [])).toEqual([]);
  });

  it('Scenario C: teacher Exam dropdown ⊆ assigned class ids; admin sees full set', () => {
    const classes = activeClassesInOrder([
      { id: 'c8', name: 'Grade 8', sequenceNo: 8, status: 'ACTIVE' },
      { id: 'c9', name: 'Grade 9', sequenceNo: 9, status: 'ACTIVE' },
      { id: 'c10', name: 'Grade 10', sequenceNo: 10, status: 'ACTIVE' },
    ]);
    const sections = [
      { id: 's8a', classId: 'c8' },
      { id: 's9b', classId: 'c9' },
      { id: 's10c', classId: 'c10' },
    ];
    const teacher = teacherScopedClasses(classes, sections, {
      isTeacher: true,
      sectionIds: ['s8a', 's9b'],
    });
    expect(teacher.map((c) => c.name)).toEqual(['Grade 8', 'Grade 9']);
    const admin = teacherScopedClasses(classes, sections, { isTeacher: false });
    expect(admin.map((c) => c.name)).toEqual(['Grade 8', 'Grade 9', 'Grade 10']);
  });

  it('parses Class/Standard/Division prefixes and builds filter labels from academic rows', () => {
    expect(parseClassLabel('Class 7-A')).toEqual({ grade: '7', section: 'A' });
    expect(parseClassLabel('Standard 3-C')).toEqual({ grade: '3', section: 'C' });
    expect(parseClassLabel('Division 2-B')).toEqual({ grade: '2', section: 'B' });
    expect(
      sectionFilterLabelsFromAcademic(
        [
          { studentLabel: 'Grade 8-A', classId: 'c8', name: 'A' },
          { classId: 'c9', name: 'B' },
        ],
        [{ id: 'c8', name: 'Grade 8' }, { id: 'c9', name: 'Grade 9' }],
      ),
    ).toEqual(['Grade 8', 'Grade 8-A', 'Grade 9', 'Grade 9-B']);
  });
});
