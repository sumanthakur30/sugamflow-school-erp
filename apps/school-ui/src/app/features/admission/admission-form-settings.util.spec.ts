import {
  ADMISSION_FORM_KEY,
  advancedFormBuilderHref,
  allEnabled,
  applyFieldFlags,
  groupRowsBySection,
  rowsFromForm,
  setAllEnabled,
} from './admission-form-settings.util';

describe('admission-form-settings.util', () => {
  const sample = {
    formKey: ADMISSION_FORM_KEY,
    title: 'Admission Application',
    sections: [
      {
        id: 'applicant',
        title: 'Applicant',
        fields: [
          { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', enabled: true, showInListing: true },
          { key: 'email', label: 'Email', type: 'EMAIL', enabled: false, showInListing: false },
        ],
      },
      {
        id: 'guardian',
        title: 'Parent / Guardian',
        fields: [{ key: 'fatherName', label: 'Father Name', type: 'TEXTBOX' }],
      },
    ],
  };

  it('flattens fields with D7 defaults for missing flags', () => {
    const rows = rowsFromForm(sample);
    expect(rows.length).toBe(3);
    expect(rows[0].enabled).toBe(true);
    expect(rows[1].enabled).toBe(false);
    expect(rows[2].enabled).toBe(true);
    expect(rows[2].showOnPrint).toBe(true);
    expect(rows[2].showInListing).toBe(false);
  });

  it('groups by section and supports check/uncheck all', () => {
    const rows = rowsFromForm(sample);
    const groups = groupRowsBySection(rows);
    expect(groups.length).toBe(2);
    expect(groups[0].sectionTitle).toBe('Applicant');
    expect(allEnabled(rows)).toBe(false);
    expect(allEnabled(setAllEnabled(rows, true))).toBe(true);
    expect(setAllEnabled(rows, false).every((r) => !r.enabled)).toBe(true);
  });

  it('applies flags and derives listColumns without dropping other payload keys', () => {
    const rows = setAllEnabled(rowsFromForm(sample), true).map((r) =>
      r.key === 'fullName' || r.key === 'fatherName' ? { ...r, showInListing: true } : r,
    );
    const next = applyFieldFlags({ ...sample, validationRules: [] }, rows);
    expect(next.validationRules).toEqual([]);
    const email = next.sections?.[0]?.fields?.find((f) => f.key === 'email');
    expect(email?.enabled).toBe(true);
    expect(next.listColumns).toEqual(['fullName', 'fatherName']);
  });

  it('builds the advanced Form Builder deep-link', () => {
    expect(advancedFormBuilderHref()).toBe('/admin/forms?form=admission_form');
  });
});
