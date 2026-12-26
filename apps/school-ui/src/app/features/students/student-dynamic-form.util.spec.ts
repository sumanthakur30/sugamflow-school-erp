import { validateFullFormDefinition } from '../../shared/form-layout/form-layout-validation.util';
import {
  admitDefinitionFieldKeys,
  answersFromRecord,
  applyAnswersToRecord,
  buildStudentAdmitDefinition,
  collectAdmitAnswersFromRecord,
  studentDynamicFormsEnabled,
  syncSameAddressAnswers,
  toStudentEditRuntimeDefinition,
} from './student-dynamic-form.util';

describe('student-dynamic-form.util', () => {
  it('defaults dynamic forms enabled unless localStorage kill-switch is 0', () => {
    const key = 'sf.student-dynamic-forms';
    const store: Record<string, string> = {};
    const fake = {
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => {
        store[k] = String(v);
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    };
    const g = globalThis as { localStorage?: typeof fake };
    const prev = g.localStorage;
    g.localStorage = fake;
    try {
      expect(studentDynamicFormsEnabled()).toBe(true);
      fake.setItem(key, '0');
      expect(studentDynamicFormsEnabled()).toBe(false);
      fake.removeItem(key);
      expect(studentDynamicFormsEnabled()).toBe(true);
    } finally {
      if (prev) g.localStorage = prev;
      else delete g.localStorage;
    }
  });

  it('builds edit runtime with tabs, hidden class/house, and More extras', () => {
    const runtime = toStudentEditRuntimeDefinition(
      {
        formKey: 'student_master',
        sections: [
          {
            id: 'main',
            title: 'Main',
            fields: [
              { key: 'fullName', label: 'Name', type: 'TEXTBOX', mandatory: true },
              { key: 'classApplied', label: 'Class', type: 'TEXTBOX' },
              { key: 'classGrade', label: 'Grade', type: 'TEXTBOX' },
              { key: 'house', label: 'House', type: 'DROPDOWN' },
              { key: 'guardians', label: 'Guardians', type: 'TEXTBOX' },
            ],
          },
        ],
      },
      {
        editableExtraKeys: ['fatherName', 'gender', 'house', 'bloodGroup'],
        genderOptions: ['Male', 'Female', 'Other'],
        houseOptions: ['Red', 'Blue'],
      },
    );
    expect(runtime.layoutMode).toBe('TABS');
    const main = runtime.sections?.find((s) => s.id === 'main');
    const byKey = Object.fromEntries((main?.fields ?? []).map((f) => [f.key, f]));
    expect(byKey['fullName'].enabled).not.toBe(false);
    expect(byKey['classApplied'].enabled).toBe(false);
    expect(byKey['classGrade'].enabled).toBe(false);
    expect(byKey['house'].enabled).toBe(false);
    expect(byKey['guardians']).toBe(undefined);
    // Soft-inject Blood Group onto main (near age/DOB) when published form lacks it.
    expect(byKey['bloodGroup'].type).toBe('DROPDOWN');
    expect(byKey['bloodGroup'].options).toEqual([
      'A+',
      'A-',
      'B+',
      'B-',
      'AB+',
      'AB-',
      'O+',
      'O-',
    ]);
    const more = runtime.sections?.find((s) => s.id === '_more');
    expect(more?.fields?.some((f) => f.key === 'fatherName')).toBe(true);
    expect(more?.fields?.some((f) => f.key === 'gender')).toBe(true);
    // house already in main — not duplicated in More
    expect(more?.fields?.some((f) => f.key === 'house')).toBe(false);
    // bloodGroup soft-injected on main — not duplicated in More
    expect(more?.fields?.some((f) => f.key === 'bloodGroup')).toBe(false);
  });

  it('normalizes existing bloodGroup to ABO dropdown and places soft-inject after age', () => {
    const withBlood = toStudentEditRuntimeDefinition({
      formKey: 'student_master',
      sections: [
        {
          id: 'profile',
          title: 'Profile',
          fields: [{ key: 'bloodGroup', label: 'Blood Group', type: 'TEXTBOX' }],
        },
      ],
    });
    const blood = withBlood.sections
      ?.flatMap((s) => s.fields ?? [])
      .find((f) => f.key === 'bloodGroup');
    expect(blood?.type).toBe('DROPDOWN');
    expect(blood?.options?.length).toBe(8);

    const withAge = toStudentEditRuntimeDefinition({
      formKey: 'student_master',
      sections: [
        {
          id: 'main',
          title: 'Student',
          fields: [
            { key: 'fullName', label: 'Name', type: 'TEXTBOX' },
            { key: 'age', label: 'Age', type: 'NUMBER' },
            { key: 'mobile', label: 'Mobile', type: 'PHONE' },
          ],
        },
      ],
    });
    const keys = (withAge.sections?.[0].fields ?? []).map((f) => f.key);
    expect(keys.indexOf('bloodGroup')).toBe(keys.indexOf('age') + 1);
  });

  it('builds quick / wizard step / full admit definitions', () => {
    const quick = buildStudentAdmitDefinition('quick');
    expect(quick.sections?.map((s) => s.id)).toEqual(['quick']);
    expect(admitDefinitionFieldKeys(quick)).toContain('firstName');
    expect(admitDefinitionFieldKeys(quick)).not.toContain('middleName');

    const step1 = buildStudentAdmitDefinition('wizard', { step: 1 });
    expect(step1.sections?.map((s) => s.id)).toEqual(['personal', 'academic']);
    expect(step1.layoutMode).toBe('SINGLE');

    const step2 = buildStudentAdmitDefinition('wizard', { step: 2 });
    expect(step2.sections?.map((s) => s.id)).toEqual(['family', 'address']);

    const full = buildStudentAdmitDefinition('full');
    expect(full.sections?.length).toBe(5);
    expect(admitDefinitionFieldKeys(full)).toContain('guardianDifferent');
  });

  it('syncs same-address answers and applies booleans back to records', () => {
    const synced = syncSameAddressAnswers({
      sameAddress: true,
      permanentAddress: 'Line 1',
      permanentPin: '110001',
      address: 'old',
    });
    expect(synced['address']).toBe('Line 1');
    expect(synced['pinCode']).toBe('110001');

    const target: Record<string, unknown> = { guardianDifferent: false, firstName: '' };
    applyAnswersToRecord(target, { guardianDifferent: true, firstName: 'Ada' });
    expect(target['guardianDifferent']).toBe(true);
    expect(target['firstName']).toBe('Ada');
  });

  it('validates the full admit form from host answers, not only the last wizard step', () => {
    const full = buildStudentAdmitDefinition('full');
    const lastStepOnly = answersFromRecord(
      { medicalInfo: '', emergencyContactNumber: '' },
      admitDefinitionFieldKeys(buildStudentAdmitDefinition('wizard', { step: 3 })),
    );
    expect(validateFullFormDefinition(full, lastStepOnly)['firstName']).toBeTruthy();

    const host = {
      firstName: 'Sreshth',
      lastName: 'Vats',
      dateOfBirth: '2021-03-24',
      gender: 'Male',
      bloodGroup: 'A+',
      nationality: 'Indian',
      religion: 'Hindu',
      category: 'General',
      admissionDate: '2026-12-22',
      admissionType: 'New',
      status: 'ACTIVE',
      primaryContact: 'FATHER',
      sameAddress: true,
    };
    const answers = collectAdmitAnswersFromRecord(host, full);
    const errors = validateFullFormDefinition(full, answers);
    expect(errors['firstName']).toBeFalsy();
    expect(errors['lastName']).toBeFalsy();
    expect(errors['dateOfBirth']).toBeFalsy();
    expect(errors['gender']).toBeFalsy();
    expect(errors['admissionDate']).toBeFalsy();
  });
});
