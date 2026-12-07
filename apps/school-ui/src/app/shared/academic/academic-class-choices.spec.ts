import {
  appliedClassSectionLabel,
  classOnlyEnrollmentHelp,
  classOptionsFromAcademic,
  gradeChoicesFromAcademic,
  parseClassLabel,
  reconcileAdmissionClassPicker,
  resolveClassOptionName,
  sectionFilterLabelsFromAcademic,
  sectionLetterChoicesFromAcademic,
  sectionOptionsForClass,
  sectionRequiredForClassEnrollment,
  teacherScopedClasses,
  validateClassSectionEnrollment,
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

  it('loads all configured classes including Nursery/LKG/UKG for Class Applied dropdowns', () => {
    const options = classOptionsFromAcademic([
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
      { id: 'l', name: 'LKG', sequenceNo: 20, status: 'ACTIVE' },
      { id: 'u', name: 'UKG', sequenceNo: 30, status: 'ACTIVE' },
      { id: 'c1', name: 'Grade 1', sequenceNo: 40, status: 'ACTIVE' },
      { id: 'c12', name: 'Grade 12', sequenceNo: 150, status: 'ACTIVE' },
      { id: 'x', name: 'Inactive', sequenceNo: 999, status: 'INACTIVE' },
      { id: '', name: 'NoId', sequenceNo: 1, status: 'ACTIVE' },
    ]);
    expect(options.map((row) => row.name)).toEqual(['Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 12']);
  });

  it('filters sections to the selected class only and prefers studentLabel for applied label', () => {
    const classes = [
      { id: 'c1', name: 'Grade 1', sequenceNo: 40, status: 'ACTIVE' },
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
    ];
    const sections = [
      { id: 's1a', classId: 'c1', name: 'A', studentLabel: 'Grade 1-A', status: 'ACTIVE' },
      { id: 's1b', classId: 'c1', name: 'B', studentLabel: 'Grade 1-B', status: 'ACTIVE' },
      { id: 'sna', classId: 'n', name: 'A', studentLabel: 'Nursery-A', status: 'ACTIVE' },
    ];
    expect(sectionOptionsForClass(sections, classes, 'Grade 1').map((s) => s.name)).toEqual(['A', 'B']);
    expect(sectionOptionsForClass(sections, classes, 'Nursery').map((s) => s.name)).toEqual(['A']);
    expect(sectionOptionsForClass(sections, classes, '')).toEqual([]);
    expect(
      appliedClassSectionLabel('Grade 1', 'A', { studentLabel: 'Grade 1-A', classNoun: 'Class' }),
    ).toBe('Grade 1-A');
    expect(appliedClassSectionLabel('Nursery', 'A')).toBe('Nursery-A');
    expect(appliedClassSectionLabel('5', 'B', { classNoun: 'Class' })).toBe('Class 5-B');
    const withFive = classOptionsFromAcademic([
      ...classes,
      { id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' },
    ]);
    expect(resolveClassOptionName(withFive, '5', 'Grade 5-B')).toBe('Grade 5');
    expect(resolveClassOptionName(classOptionsFromAcademic(classes), 'Nursery', 'Nursery-A')).toBe(
      'Nursery',
    );
  });

  it('CSM-4: deactivated class/section disappear from dependent Class Applied helpers', () => {
    const classes = [
      { id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' },
      { id: 'c6', name: 'Grade 6', sequenceNo: 90, status: 'INACTIVE' },
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
    ];
    const sections = [
      { id: 's5a', classId: 'c5', name: 'A', studentLabel: 'Grade 5-A', status: 'ACTIVE' },
      { id: 's5b', classId: 'c5', name: 'B', studentLabel: 'Grade 5-B', status: 'INACTIVE' },
      { id: 's6a', classId: 'c6', name: 'A', studentLabel: 'Grade 6-A', status: 'ACTIVE' },
    ];

    expect(classOptionsFromAcademic(classes).map((row) => row.name)).toEqual(['Nursery', 'Grade 5']);
    expect(gradeChoicesFromAcademic(sections, classes)).toEqual(['5']);
    expect(sectionLetterChoicesFromAcademic(sections)).toEqual(['A']);
    expect(sectionOptionsForClass(sections, classes, 'Grade 5').map((s) => s.name)).toEqual(['A']);
    expect(sectionOptionsForClass(sections, classes, 'Grade 6')).toEqual([]);
    expect(sectionFilterLabelsFromAcademic(sections, classes)).toEqual([
      'Grade 5',
      'Grade 5-A',
      'Nursery',
    ]);
  });

  it('CSM-4: reconcile clears picker when class/section was deactivated after reload', () => {
    const active = classOptionsFromAcademic([
      { id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' },
    ]);
    const sections = [
      { id: 's5a', classId: 'c5', name: 'A', studentLabel: 'Grade 5-A', status: 'ACTIVE' },
      { id: 's5b', classId: 'c5', name: 'B', studentLabel: 'Grade 5-B', status: 'INACTIVE' },
    ];

    expect(
      reconcileAdmissionClassPicker({
        classGrade: 'Grade 6',
        sectionLetter: 'A',
        classes: active,
        sections,
      }),
    ).toEqual({ classGrade: '', sectionLetter: '', changed: true });

    expect(
      reconcileAdmissionClassPicker({
        classGrade: 'Grade 5',
        sectionLetter: 'B',
        classes: active,
        sections,
      }),
    ).toEqual({ classGrade: 'Grade 5', sectionLetter: '', changed: true });

    expect(
      reconcileAdmissionClassPicker({
        classGrade: 'Grade 5',
        sectionLetter: 'A',
        classes: active,
        sections,
      }),
    ).toEqual({ classGrade: 'Grade 5', sectionLetter: 'A', changed: false });
  });

  it('CSR-2 / D2a: section required only when class has ≥1 ACTIVE section', () => {
    const classes = [
      { id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' },
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
    ];
    const sections = [
      { id: 's5a', classId: 'c5', name: 'A', studentLabel: 'Grade 5-A', status: 'ACTIVE' },
      { id: 's5b', classId: 'c5', name: 'B', studentLabel: 'Grade 5-B', status: 'INACTIVE' },
    ];

    expect(sectionRequiredForClassEnrollment(sections, classes, 'Grade 5')).toBe(true);
    expect(sectionRequiredForClassEnrollment(sections, classes, 'Nursery')).toBe(false);
    expect(sectionRequiredForClassEnrollment([], classes, 'Grade 5')).toBe(false);

    // Admission path — class mandatory + ACTIVE sections → section required.
    expect(
      validateClassSectionEnrollment({
        className: 'Grade 5',
        sectionName: '',
        classMandatory: true,
        sections,
        classes,
      }),
    ).toEqual({ sectionError: 'Select Section is required' });

    expect(
      validateClassSectionEnrollment({
        className: 'Grade 5',
        sectionName: 'A',
        classMandatory: true,
        sections,
        classes,
      }),
    ).toEqual({});

    // Admission / Add Student — 0 ACTIVE sections → class-only OK.
    expect(
      validateClassSectionEnrollment({
        className: 'Nursery',
        sectionName: '',
        classMandatory: true,
        sections,
        classes,
      }),
    ).toEqual({});

    // Class field not mandatory → neither class nor section forced.
    expect(
      validateClassSectionEnrollment({
        className: '',
        sectionName: '',
        classMandatory: false,
        sections,
        classes,
      }),
    ).toEqual({});

    expect(
      validateClassSectionEnrollment({
        className: '',
        sectionName: '',
        classMandatory: true,
        sections,
        classes,
        classNoun: 'Class',
      }),
    ).toEqual({ classError: 'Select Class is required' });
  });

  it('CSR-2 / D2a: applied label supports class-only enrollment and exact classApplied hydrate', () => {
    expect(appliedClassSectionLabel('Nursery', '', { allowClassOnly: true })).toBe('Nursery');
    expect(appliedClassSectionLabel('Grade 5', '', { allowClassOnly: true })).toBe('Grade 5');
    expect(appliedClassSectionLabel('Grade 5', '')).toBe('');
    expect(
      appliedClassSectionLabel('Grade 5', 'A', { studentLabel: 'Grade 5-A', allowClassOnly: true }),
    ).toBe('Grade 5-A');

    const options = classOptionsFromAcademic([
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
      { id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' },
    ]);
    expect(resolveClassOptionName(options, '', 'Nursery')).toBe('Nursery');
    expect(resolveClassOptionName(options, '', 'Grade 5')).toBe('Grade 5');
  });

  it('CSR-6 / D2a: inactive-only sections still allow class-only enrollment', () => {
    const classes = [{ id: 'c5', name: 'Grade 5', sequenceNo: 80, status: 'ACTIVE' }];
    const sections = [
      { id: 's5b', classId: 'c5', name: 'B', studentLabel: 'Grade 5-B', status: 'INACTIVE' },
    ];

    expect(sectionRequiredForClassEnrollment(sections, classes, 'Grade 5')).toBe(false);
    expect(
      validateClassSectionEnrollment({
        className: 'Grade 5',
        sectionName: '',
        classMandatory: true,
        sections,
        classes,
      }),
    ).toEqual({});
    expect(
      validateClassSectionEnrollment({
        className: 'Grade 5',
        sectionName: '',
        classMandatory: true,
        sections: [
          { id: 's5a', classId: 'c5', name: 'A', studentLabel: 'Grade 5-A', status: 'ACTIVE' },
        ],
        classes,
        sectionNoun: 'Division',
      }),
    ).toEqual({ sectionError: 'Select Division is required' });
  });

  it('CSR-6 / D2a: class-only help + reconcile keeps empty section when none ACTIVE', () => {
    expect(classOnlyEnrollmentHelp()).toBe(
      'This class has no active sections — the student enrolls directly into the class.',
    );
    expect(classOnlyEnrollmentHelp('Grade', 'Division')).toBe(
      'This grade has no active divisions — the student enrolls directly into the grade.',
    );

    const active = classOptionsFromAcademic([
      { id: 'n', name: 'Nursery', sequenceNo: 10, status: 'ACTIVE' },
    ]);
    expect(
      reconcileAdmissionClassPicker({
        classGrade: 'Nursery',
        sectionLetter: '',
        classes: active,
        sections: [],
      }),
    ).toEqual({ classGrade: 'Nursery', sectionLetter: '', changed: false });
  });
});
