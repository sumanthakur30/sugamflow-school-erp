import {
  admitDefinitionFieldKeys,
  applyAnswersToRecord,
  buildStudentAdmitDefinition,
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
        editableExtraKeys: ['fatherName', 'gender', 'house'],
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
    const more = runtime.sections?.find((s) => s.id === '_more');
    expect(more?.fields?.some((f) => f.key === 'fatherName')).toBe(true);
    expect(more?.fields?.some((f) => f.key === 'gender')).toBe(true);
    // house already in main — not duplicated in More
    expect(more?.fields?.some((f) => f.key === 'house')).toBe(false);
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
});
