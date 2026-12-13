import {
  classAppliedLabel,
  isClassAppliedKey,
  isClassPartKey,
  parseClassLabel,
  resolveFormVersion,
  toAdmissionRuntimeDefinition,
  toDynamicFormDefinition,
  toPublicFormDefinition,
} from './admission-dynamic-form.util';

describe('admission-dynamic-form.util', () => {
  it('maps form payload and resolves version', () => {
    const def = toDynamicFormDefinition(
      {
        formKey: 'admission_form',
        version: 4,
        layoutMode: 'TABS',
        sections: [
          {
            id: 'applicant',
            title: 'Applicant',
            fields: [
              { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', mandatory: true, enabled: true },
              { key: 'email', label: 'Email', type: 'EMAIL', enabled: false },
            ],
          },
        ],
        conditionalVisibility: [{ fieldKey: 'email', visibleWhenKey: 'x', visibleWhenValues: ['y'] }],
      },
      { formKey: 'admission_form' },
    );
    expect(def.formKey).toBe('admission_form');
    expect(def.formVersion).toBe(4);
    expect(def.layoutMode).toBe('TABS');
    expect(def.sections?.[0].fields?.[1].enabled).toBe(false);
    expect(resolveFormVersion({ version: 2 }, 9)).toBe(9);
  });

  it('hides class picker fields in admission runtime definition', () => {
    const base = toDynamicFormDefinition({
      sections: [
        {
          id: 'a',
          title: 'A',
          fields: [
            { key: 'classApplied', label: 'Class', type: 'DROPDOWN', mandatory: true },
            { key: 'classGrade', label: 'Grade', type: 'TEXTBOX', mandatory: true },
            { key: 'sectionLetter', label: 'Section', type: 'TEXTBOX', mandatory: true },
            { key: 'house', label: 'House', type: 'DROPDOWN' },
            { key: 'fullName', label: 'Name', type: 'TEXTBOX', mandatory: true },
          ],
        },
      ],
    });
    const runtime = toAdmissionRuntimeDefinition(base);
    const byKey = Object.fromEntries(
      (runtime.sections?.[0].fields ?? []).map((f) => [f.key, f]),
    );
    expect(byKey['classApplied'].enabled).toBe(false);
    expect(byKey['classGrade'].enabled).toBe(false);
    expect(byKey['sectionLetter'].enabled).toBe(false);
    expect(byKey['fullName'].enabled).not.toBe(false);
    expect(byKey['house'].options).toEqual(['Red', 'Blue', 'Green', 'Yellow']);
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
    expect(isClassAppliedKey('classApplied')).toBe(true);
    expect(isClassPartKey('sectionLetter')).toBe(true);
  });

  it('fills incomplete bloodGroup options on existing field', () => {
    const base = toDynamicFormDefinition({
      sections: [
        {
          id: 'applicant',
          title: 'Applicant',
          fields: [
            { key: 'fullName', label: 'Name', type: 'TEXTBOX', mandatory: true },
            {
              key: 'bloodGroup',
              label: 'Blood Group',
              type: 'TEXTBOX',
              options: ['A+', 'O+'],
            },
          ],
        },
      ],
    });
    const runtime = toAdmissionRuntimeDefinition(base);
    const blood = (runtime.sections?.[0].fields ?? []).find((f) => f.key === 'bloodGroup');
    expect(blood?.type).toBe('DROPDOWN');
    expect(blood?.options).toEqual(['A+', 'O+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O-']);
  });

  it('builds public definition from flat fields', () => {
    const def = toPublicFormDefinition({
      formKey: 'open_day',
      formVersion: 1,
      title: 'Open day',
      fields: [{ key: 'fullName', label: 'Name', type: 'TEXTBOX', mandatory: true }],
    });
    expect(def.formKey).toBe('open_day');
    expect(def.formVersion).toBe(1);
    expect(def.sections?.[0].fields?.[0].key).toBe('fullName');
  });

  it('parses class labels', () => {
    expect(parseClassLabel('Grade 5-B')).toEqual({ grade: '5', section: 'B' });
    expect(parseClassLabel('Class 5-B')).toEqual({ grade: '5', section: 'B' });
    expect(classAppliedLabel('5', 'B')).toBe('Grade 5-B');
    expect(classAppliedLabel('5', 'B', 'Class')).toBe('Class 5-B');
  });
});
