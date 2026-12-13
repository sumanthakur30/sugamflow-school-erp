import {
  ADMISSION_FORM_KEY,
  DEFAULT_SHOW_ON_ID_CARD_KEYS,
  DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS,
  EMPLOYEE_MASTER_FORM_KEY,
  MAX_ID_CARD_LINES,
  PARENT_MASTER_FORM_KEY,
  PARENT_TO_ID_CARD_KEY,
  SAMPLE_ID_CARD_STAFF,
  STUDENT_MASTER_FORM_KEY,
  applyParentShowOnIdCardFlags,
  applyShowOnIdCardFlags,
  canonicalIdCardKey,
  composeMockIdCardLines,
  disabledIdCardRows,
  enabledOnCardCount,
  hasAnyIdCardOrder,
  isBeyondPrintCap,
  mergeIdCardFieldRows,
  moveIdCardRow,
  overLineCap,
  parseIdCardOrder,
  printSlotForRow,
  printableIdCardRows,
  reorderIdCardRows,
  resetShowOnIdCardDefaults,
  rowsFromParentFormForIdCard,
  setShowOnIdCard,
  sortIdCardRows,
  stampIdCardOrders,
  toggleableIdCardRows,
} from './id-card-fields.util';

describe('id-card-fields.util', () => {
  const studentForm = {
    formKey: STUDENT_MASTER_FORM_KEY,
    sections: [
      {
        id: 'main',
        title: 'Student',
        fields: [
          { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
          {
            key: 'admissionNo',
            label: 'Admission No',
            type: 'TEXTBOX',
            enabled: true,
            showOnIdCard: true,
            idCardOrder: 2,
          },
          { key: 'email', label: 'Email', type: 'EMAIL', enabled: true, showOnIdCard: false },
          { key: 'legacyId', label: 'Legacy', type: 'TEXTBOX', enabled: false, showOnIdCard: true },
          { key: 'studentPhoto', label: 'Photo', type: 'IMAGE', enabled: true, showOnIdCard: true },
        ],
      },
    ],
  };

  const admissionForm = {
    formKey: ADMISSION_FORM_KEY,
    sections: [
      {
        id: 'applicant',
        title: 'Applicant',
        fields: [
          {
            key: 'admissionNo',
            label: 'Admission No',
            type: 'TEXTBOX',
            enabled: true,
            showOnIdCard: false,
            idCardOrder: 5,
          },
          {
            key: 'classApplied',
            label: 'Class',
            type: 'DROPDOWN',
            enabled: true,
            showOnIdCard: true,
            idCardOrder: 0,
          },
          { key: 'rollNo', label: 'Roll', type: 'TEXTBOX', enabled: true, showOnIdCard: false },
        ],
      },
    ],
  };

  it('merges forms with OR showOnIdCard, min idCardOrder, and skips file-like fields', () => {
    const rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    expect(rows.some((r) => r.key === 'studentPhoto')).toBe(false);
    const admission = rows.find((r) => r.key === 'admissionNo')!;
    expect(admission.showOnIdCard).toBe(true);
    expect(admission.idCardOrder).toBe(2);
    expect(admission.formKeys).toEqual([STUDENT_MASTER_FORM_KEY, ADMISSION_FORM_KEY]);
    expect(rows.find((r) => r.key === 'classApplied')?.showOnIdCard).toBe(true);
    expect(hasAnyIdCardOrder(rows)).toBe(true);
  });

  it('excludes disabled fields from toggleable list (not suggested as enabled)', () => {
    const rows = mergeIdCardFieldRows([{ formKey: STUDENT_MASTER_FORM_KEY, form: studentForm }]);
    expect(toggleableIdCardRows(rows).some((r) => r.key === 'legacyId')).toBe(false);
    expect(disabledIdCardRows(rows).some((r) => r.key === 'legacyId')).toBe(true);
  });

  it('applies toggles and idCardOrder onto the owning form payload only', () => {
    let rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    rows = setShowOnIdCard(rows, 'rollNo', true);
    rows = reorderIdCardRows(
      rows,
      toggleableIdCardRows(rows).findIndex((r) => r.key === 'rollNo'),
      0,
    );
    const stamped = applyShowOnIdCardFlags(admissionForm, rows, ADMISSION_FORM_KEY);
    const roll = stamped.sections?.[0]?.fields?.find((f) => f.key === 'rollNo');
    expect(roll?.showOnIdCard).toBe(true);
    expect(parseIdCardOrder((roll as { idCardOrder?: unknown })?.idCardOrder)).toBe(0);
    const studentStamped = applyShowOnIdCardFlags(studentForm, rows, STUDENT_MASTER_FORM_KEY);
    expect(studentStamped.sections?.[0]?.fields?.some((f) => f.key === 'rollNo')).toBe(false);
  });

  it('resets to ensureFieldVisibilityFlags recommended defaults and clears order', () => {
    const rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    const reset = resetShowOnIdCardDefaults(rows);
    for (const row of reset) {
      expect(row.idCardOrder).toBe(null);
      if (!row.enabled) {
        expect(row.showOnIdCard).toBe(false);
        continue;
      }
      expect(row.showOnIdCard).toBe(DEFAULT_SHOW_ON_ID_CARD_KEYS.has(row.key));
    }
  });

  it('honors drag reorder in mock preview and caps at MAX_ID_CARD_LINES', () => {
    let rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    const keys = [
      'admissionNo',
      'classApplied',
      'rollNo',
      'email',
      'mobile',
      'fatherName',
      'bloodGroup',
      'dateOfBirth',
      'penNumber',
      'apaarId',
    ];
    for (const key of keys) {
      if (!rows.some((r) => r.key === key)) {
        rows = [
          ...rows,
          {
            key,
            label: key,
            type: 'TEXTBOX',
            sectionTitle: 'Extra',
            formKeys: [STUDENT_MASTER_FORM_KEY],
            enabled: true,
            showOnIdCard: true,
            idCardOrder: null,
            chrome: false,
          },
        ];
      } else {
        rows = setShowOnIdCard(rows, key, true);
      }
    }
    rows = sortIdCardRows(
      rows.map((r, i) => (r.enabled ? { ...r, idCardOrder: i, showOnIdCard: !r.chrome } : r)),
    );
    // Put bloodGroup first via move
    const enabled = toggleableIdCardRows(rows);
    const from = enabled.findIndex((r) => r.key === 'bloodGroup');
    rows = reorderIdCardRows(rows, from, 0);
    const preview = composeMockIdCardLines(rows);
    expect(preview[0]?.key).toBe('bloodGroup');
    expect(enabledOnCardCount(rows)).toBeGreaterThan(MAX_ID_CARD_LINES);
    expect(overLineCap(rows)).toBe(true);
    expect(preview.length > MAX_ID_CARD_LINES).toBe(false);
  });

  it('moves rows with up/down helpers', () => {
    let rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    const before = toggleableIdCardRows(rows).map((r) => r.key);
    rows = moveIdCardRow(rows, before[0], 1);
    const after = toggleableIdCardRows(rows).map((r) => r.key);
    expect(after[1]).toBe(before[0]);
    expect(after[0]).toBe(before[1]);
  });

  it('IC-CFG-6 remaps parent_master onto guardian* without colliding with student fullName', () => {
    const parentForm = {
      formKey: PARENT_MASTER_FORM_KEY,
      sections: [
        {
          id: 'main',
          title: 'Guardian',
          fields: [
            { key: 'fullName', label: 'Guardian Name', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
            { key: 'mobile', label: 'Guardian Mobile', type: 'PHONE', enabled: true, showOnIdCard: true },
            { key: 'userId', label: 'Login', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
          ],
        },
      ],
    };
    const parentRows = rowsFromParentFormForIdCard(parentForm);
    expect(parentRows.some((r) => r.key === 'fullName')).toBe(false);
    expect(parentRows.some((r) => r.key === 'guardianFullName')).toBe(true);
    expect(parentRows.some((r) => r.key === 'guardianMobile')).toBe(true);
    expect(parentRows.some((r) => r.key === 'userId')).toBe(false);

    const withParent = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
      { formKey: PARENT_MASTER_FORM_KEY, form: parentForm, keyRemap: PARENT_TO_ID_CARD_KEY },
    ]);
    expect(withParent.some((r) => r.key === 'guardianFullName')).toBe(true);
    const stamped = applyParentShowOnIdCardFlags(parentForm, withParent);
    const mobile = stamped.sections?.[0]?.fields?.find((f) => f.key === 'mobile');
    expect(mobile?.showOnIdCard).toBe(true);
  });

  it('keeps employee_master staff rows separate from student forms (D3)', () => {
    const employeeForm = {
      formKey: EMPLOYEE_MASTER_FORM_KEY,
      sections: [
        {
          id: 'employee',
          title: 'Employee',
          fields: [
            { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
            { key: 'employeeNo', label: 'Employee No', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
            { key: 'designation', label: 'Designation', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
            { key: 'department', label: 'Department', type: 'TEXTBOX', enabled: true, showOnIdCard: true },
            { key: 'mobile', label: 'Mobile', type: 'PHONE', enabled: true, showOnIdCard: false },
            { key: 'staffPhoto', label: 'Staff Photograph', type: 'IMAGE', enabled: true, showOnIdCard: false },
          ],
        },
      ],
    };
    const staffRows = mergeIdCardFieldRows([{ formKey: EMPLOYEE_MASTER_FORM_KEY, form: employeeForm }]);
    const studentRows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    expect(staffRows.some((r) => r.key === 'admissionNo')).toBe(false);
    expect(studentRows.some((r) => r.key === 'employeeNo')).toBe(false);
    expect(staffRows.some((r) => r.key === 'staffPhoto')).toBe(false); // IMAGE chrome skipped
    const reset = resetShowOnIdCardDefaults(staffRows, DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS);
    for (const row of reset) {
      expect(row.showOnIdCard).toBe(DEFAULT_STAFF_SHOW_ON_ID_CARD_KEYS.has(row.key));
    }
    const preview = composeMockIdCardLines(staffRows, SAMPLE_ID_CARD_STAFF);
    expect(preview.some((l) => l.key === 'designation')).toBe(true);
    expect(preview[0]?.value).not.toBe('');
  });

  it('collapses dob + dateOfBirth aliases into one catalog row and one mock line', () => {
    expect(canonicalIdCardKey('dob')).toBe('dateOfBirth');
    expect(canonicalIdCardKey('mobileNo')).toBe('mobile');
    const form = {
      formKey: STUDENT_MASTER_FORM_KEY,
      sections: [
        {
          id: 'profile',
          title: 'Profile',
          fields: [
            { key: 'dob', label: 'DOB', type: 'DATE', enabled: true, showOnIdCard: true },
            { key: 'dateOfBirth', label: 'Date of Birth', type: 'DATE', enabled: true, showOnIdCard: true },
            { key: 'bloodGroup', label: 'Blood Group', type: 'DROPDOWN', enabled: true, showOnIdCard: true },
          ],
        },
      ],
    };
    const rows = mergeIdCardFieldRows([{ formKey: STUDENT_MASTER_FORM_KEY, form }]);
    expect(rows.filter((r) => r.key === 'dateOfBirth').length).toBe(1);
    expect(rows.some((r) => r.key === 'dob')).toBe(false);
    const preview = composeMockIdCardLines(rows);
    expect(preview.filter((l) => l.key === 'dateOfBirth').length).toBe(1);
    expect(preview.some((l) => l.key === 'dob')).toBe(false);
  });

  it('counts at most one class key and ignores sectionLetter toward the line cap', () => {
    let rows = mergeIdCardFieldRows([
      { formKey: STUDENT_MASTER_FORM_KEY, form: studentForm },
      { formKey: ADMISSION_FORM_KEY, form: admissionForm },
    ]);
    for (const key of [
      'admissionNo',
      'rollNo',
      'classApplied',
      'classGrade',
      'sectionLetter',
      'mobile',
      'gender',
      'schoolStudentId',
      'dateOfBirth',
      'bloodGroup',
      'guardianFullName',
    ]) {
      if (!rows.some((r) => r.key === key)) {
        rows = [
          ...rows,
          {
            key,
            label: key,
            type: 'TEXTBOX',
            sectionTitle: 'Extra',
            formKeys: [STUDENT_MASTER_FORM_KEY],
            enabled: true,
            showOnIdCard: true,
            idCardOrder: null,
            chrome: false,
          },
        ];
      } else {
        rows = setShowOnIdCard(rows, key, true);
      }
    }
    rows = stampIdCardOrders(rows);
    expect(hasAnyIdCardOrder(rows)).toBe(true);
    const printable = printableIdCardRows(rows);
    expect(printable.filter((r) => r.key === 'sectionLetter').length).toBe(0);
    expect(printable.filter((r) => ['classApplied', 'classGrade', 'classSection'].includes(r.key)).length).toBe(1);
    expect(printSlotForRow(rows, 'bloodGroup')).toBeTruthy();
    expect(isBeyondPrintCap(rows, 'bloodGroup')).toBe(false);
    // Drag Blood Group first — mock + stamp keep it printable under the cap.
    const enabled = toggleableIdCardRows(rows);
    const from = enabled.findIndex((r) => r.key === 'bloodGroup');
    rows = reorderIdCardRows(rows, from, 0);
    expect(printSlotForRow(rows, 'bloodGroup')).toBe(1);
    const preview = composeMockIdCardLines(rows);
    expect(preview[0]?.key).toBe('bloodGroup');
    expect(preview.filter((l) => ['classApplied', 'classGrade'].includes(l.key)).length).toBe(1);
  });
});
