import {
  FORM_EDIT_SCOPES,
  FORM_LAYOUT_MODES,
  FORM_ROLE_OPTIONS,
  FORM_STUDENTS_ADMIT,
  FORM_ADMISSION_APPLICATION,
  FORM_STUDENT_MASTER,
  FORM_FEE_STRUCTURE,
  FORM_EMPLOYEE_MASTER,
  FORM_COMPLIANCE_DOCUMENT,
  DEFAULT_ADMIT_LAYOUT_TABS,
  DEFAULT_ADMISSION_LAYOUT_TABS,
  DEFAULT_STUDENT_MASTER_LAYOUT_TABS,
} from './form-layout-config.models';

describe('form-layout-config.models', () => {
  it('exposes school/campus/role edit scopes for Phase 4', () => {
    expect(FORM_EDIT_SCOPES.map((s) => s.value)).toEqual(['SCHOOL', 'CAMPUS', 'ROLE']);
    expect(FORM_ROLE_OPTIONS).toContain('TEACHER');
    expect(FORM_STUDENTS_ADMIT).toBe('students.admit');
    expect(FORM_ADMISSION_APPLICATION).toBe('admission_form');
    expect(FORM_STUDENT_MASTER).toBe('student_master');
  });

  it('keeps layout modes and default admit tabs', () => {
    expect(FORM_LAYOUT_MODES.map((m) => m.value)).toEqual(['TABS', 'WIZARD_STEPS', 'SINGLE']);
    expect(DEFAULT_ADMIT_LAYOUT_TABS.length).toBe(3);
    expect(DEFAULT_ADMIT_LAYOUT_TABS[0].key).toBe('student');
    expect(DEFAULT_ADMIT_LAYOUT_TABS[2].sectionIds).toContain('fees');
  });

  it('seeds Admission Application default tabs (Phase 5)', () => {
    expect(DEFAULT_ADMISSION_LAYOUT_TABS.length).toBe(3);
    expect(DEFAULT_ADMISSION_LAYOUT_TABS[0].key).toBe('applicant');
    expect(DEFAULT_ADMISSION_LAYOUT_TABS[1].sectionIds).toContain('government_ids');
    expect(DEFAULT_ADMISSION_LAYOUT_TABS[2].payload?.['hostChrome']).toContain('paper');
  });

  it('seeds Student Master default tabs (Phase 6)', () => {
    expect(DEFAULT_STUDENT_MASTER_LAYOUT_TABS.length).toBe(6);
    expect(DEFAULT_STUDENT_MASTER_LAYOUT_TABS[0].sectionIds).toContain('main');
    expect(DEFAULT_STUDENT_MASTER_LAYOUT_TABS[5].key).toBe('more');
    expect(DEFAULT_STUDENT_MASTER_LAYOUT_TABS[5].mandatory).toBeFalse();
  });

  it('exposes Phase 8 wave-2 registry keys', () => {
    expect(FORM_FEE_STRUCTURE).toBe('fee_structure');
    expect(FORM_EMPLOYEE_MASTER).toBe('employee_master');
    expect(FORM_COMPLIANCE_DOCUMENT).toBe('compliance_document');
  });
});
