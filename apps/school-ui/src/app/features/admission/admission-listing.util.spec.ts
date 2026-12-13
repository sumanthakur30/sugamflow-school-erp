import { DynamicFormDefinition } from '../../shared/dynamic-form/dynamic-form.models';
import { EffectiveListConfig } from '../../shared/list-toolbar/list-config.models';
import {
  DEFAULT_META_LIST_KEYS,
  resolveListingColumns,
  resolveMetaListColumnKeys,
  resolveRegisterColumnDefs,
  resolveStatusFilterDefault,
  resolveStatusFilterVisible,
  resolveVisibleRowActions,
} from './admission-listing.util';

function sampleForm(overrides?: Partial<DynamicFormDefinition>): DynamicFormDefinition {
  return {
    formKey: 'admission_form',
    sections: [
      {
        id: 'applicant',
        title: 'Applicant',
        fields: [
          { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', enabled: true, showInListing: true },
          { key: 'mobile', label: 'Mobile', type: 'PHONE', enabled: true, showInListing: true },
          { key: 'email', label: 'Email', type: 'EMAIL', enabled: true, showInListing: false },
        ],
      },
      {
        id: 'academic',
        title: 'Academic',
        fields: [
          {
            key: 'classApplied',
            label: 'Class Applied',
            type: 'DROPDOWN',
            enabled: true,
            showInListing: true,
          },
          { key: 'classGrade', label: 'Grade', type: 'TEXTBOX', enabled: true, showInListing: true },
          {
            key: 'sectionLetter',
            label: 'Section',
            type: 'TEXTBOX',
            enabled: true,
            showInListing: true,
          },
          { key: 'rollNo', label: 'Roll Number', type: 'TEXTBOX', enabled: true, showInListing: true },
          {
            key: 'admissionNo',
            label: 'Admission No',
            type: 'TEXTBOX',
            enabled: true,
            showInListing: true,
          },
        ],
      },
      {
        id: 'guardian',
        title: 'Guardian',
        fields: [
          {
            key: 'fatherName',
            label: 'Father Name',
            type: 'TEXTBOX',
            enabled: true,
            showInListing: true,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('admission-listing.util', () => {
  it('prefers listColumns from the published form and collapses classGrade', () => {
    const form = sampleForm({
      listColumns: [
        'admissionNo',
        'rollNo',
        'fullName',
        'fatherName',
        'classApplied',
        'classGrade',
        'sectionLetter',
        'mobile',
        'email',
      ],
    });
    expect(resolveMetaListColumnKeys(form)).toEqual([
      'admissionNo',
      'rollNo',
      'fullName',
      'fatherName',
      'classApplied',
      'sectionLetter',
      'mobile',
      'email',
    ]);
  });

  it('drops disabled fields even when listed in listColumns', () => {
    const form = sampleForm({
      listColumns: ['fullName', 'email', 'mobile'],
      sections: [
        {
          id: 'applicant',
          title: 'Applicant',
          fields: [
            { key: 'fullName', label: 'Full Name', type: 'TEXTBOX', enabled: true, showInListing: true },
            { key: 'email', label: 'Email', type: 'EMAIL', enabled: false, showInListing: true },
            { key: 'mobile', label: 'Mobile', type: 'PHONE', enabled: true, showInListing: true },
          ],
        },
      ],
    });
    expect(resolveMetaListColumnKeys(form)).toEqual(['fullName', 'mobile']);
  });

  it('derives from showInListing when listColumns is missing', () => {
    const form = sampleForm({ listColumns: undefined });
    const keys = resolveMetaListColumnKeys(form);
    expect(keys).toContain('fullName');
    expect(keys).toContain('fatherName');
    expect(keys).toContain('admissionNo');
    expect(keys).not.toContain('email');
    expect(keys).not.toContain('classGrade'); // collapsed behind classApplied
  });

  it('falls back to D5 defaults when no flags are set', () => {
    const form: DynamicFormDefinition = {
      formKey: 'admission_form',
      sections: [
        {
          id: 'main',
          title: 'Main',
          fields: DEFAULT_META_LIST_KEYS.map((key) => ({
            key,
            label: key,
            type: 'TEXTBOX',
            enabled: true,
          })),
        },
      ],
    };
    expect(resolveMetaListColumnKeys(form)).toEqual([...DEFAULT_META_LIST_KEYS]);
  });

  it('appends Status / Step / Updated for the Applications table', () => {
    const cols = resolveListingColumns(
      sampleForm({ listColumns: ['fullName', 'fatherName', 'classApplied', 'sectionLetter'] }),
    );
    expect(cols.map((c) => c.key)).toEqual([
      'fullName',
      'fatherName',
      'classApplied',
      'sectionLetter',
      'status',
      'step',
      'updatedAt',
    ]);
    expect(cols.find((c) => c.key === 'fullName')?.label).toBe('Student Name');
    expect(cols.find((c) => c.key === 'classApplied')?.label).toBe('Class');
  });

  it('builds register column defs from the same metadata (export ≠ hide)', () => {
    const cols = resolveRegisterColumnDefs(
      sampleForm({ listColumns: ['admissionNo', 'fullName', 'rollNo'] }),
    );
    expect(cols).toEqual([
      { key: 'admissionNo', label: 'Admission No.' },
      { key: 'fullName', label: 'Student Name' },
      { key: 'rollNo', label: 'Roll No.' },
      { key: 'status', label: 'Status' },
      { key: 'createdAt', label: 'Applied On' },
    ]);
  });

  it('export columns keep form listColumns even when effective hides them (D7)', () => {
    const form = sampleForm({
      listColumns: ['fullName', 'fatherName', 'mobile'],
    });
    const effective: EffectiveListConfig = {
      pageKey: 'admission.applications',
      columns: [
        { key: 'fullName', source: 'FORM', visible: true, sequence: 10, label: 'Applicant' },
        { key: 'fatherName', source: 'FORM', visible: false, sequence: 20 },
        { key: 'mobile', source: 'FORM', visible: false, sequence: 30 },
      ],
    };
    const cols = resolveRegisterColumnDefs(form, effective, { includeSensitive: true });
    expect(cols.map((c) => c.key)).toEqual([
      'fullName',
      'fatherName',
      'mobile',
      'status',
      'createdAt',
    ]);
    expect(cols.find((c) => c.key === 'fullName')?.label).toBe('Applicant');
  });

  it('omits sensitive meta from export when includeSensitive is false', () => {
    const cols = resolveRegisterColumnDefs(
      sampleForm({ listColumns: ['fullName', 'mobile', 'email'] }),
      null,
      { includeSensitive: false },
    );
    expect(cols.map((c) => c.key)).toEqual(['fullName', 'status', 'createdAt']);
  });

  it('resolves row actions from effective config with permission override', () => {
    const effective: EffectiveListConfig = {
      pageKey: 'admission.applications',
      columns: [],
      actions: [
        { key: 'open', visible: true },
        { key: 'edit', visible: true },
        { key: 'print', visible: false },
        { key: 'download', visible: true },
      ],
    };
    expect(resolveVisibleRowActions(effective, { canManageAdmissions: true })).toEqual({
      open: true,
      edit: true,
      print: false,
      download: true,
    });
    expect(resolveVisibleRowActions(effective, { canManageAdmissions: false }).edit).toBe(false);
  });

  it('resolves status filter visibility and default', () => {
    expect(resolveStatusFilterVisible(null)).toBe(true);
    expect(
      resolveStatusFilterVisible({
        pageKey: 'admission.applications',
        columns: [],
        filters: [{ key: 'status', visible: false }],
      }),
    ).toBe(false);
    expect(
      resolveStatusFilterDefault({
        pageKey: 'admission.applications',
        columns: [],
        filters: [{ key: 'status', visible: true, default: 'IN_PROGRESS' }],
      }),
    ).toBe('IN_PROGRESS');
  });

  it('bridges form listColumns with effective registry (D4)', () => {
    const form = sampleForm({
      listColumns: ['fullName', 'fatherName', 'mobile', 'classApplied'],
    });
    const effective: EffectiveListConfig = {
      pageKey: 'admission.applications',
      columns: [
        {
          key: 'fatherName',
          label: 'Father',
          source: 'FORM',
          visible: false,
          sequence: 10,
        },
        {
          key: 'fullName',
          label: 'Applicant',
          source: 'FORM',
          visible: true,
          sequence: 20,
          sortable: true,
        },
        {
          key: 'mobile',
          source: 'FORM',
          visible: true,
          sequence: 30,
        },
        {
          key: 'status',
          label: 'Status',
          source: 'ENTITY',
          kind: 'status',
          visible: true,
          mandatory: true,
          sequence: 80,
          sortable: true,
        },
        {
          key: 'step',
          source: 'ENTITY',
          kind: 'step',
          visible: true,
          mandatory: true,
          sequence: 90,
        },
        {
          key: 'updatedAt',
          source: 'ENTITY',
          kind: 'updatedAt',
          visible: true,
          mandatory: true,
          sequence: 100,
          sortable: true,
        },
      ],
    };
    const cols = resolveListingColumns(form, effective);
    expect(cols.map((c) => c.key)).toEqual([
      'fullName',
      'mobile',
      'status',
      'step',
      'updatedAt',
      'classApplied', // form SoT forward-compat (absent from effective registry)
    ]);
    expect(cols.find((c) => c.key === 'fullName')?.label).toBe('Applicant');
    expect(cols.some((c) => c.key === 'fatherName')).toBe(false); // hidden by effective
  });

  it('shows registered form field when Columns & Views toggles it on (bloodGroup)', () => {
    const form = sampleForm({ listColumns: ['fullName', 'mobile'] });
    form.sections = form.sections?.map((section) =>
      section.id === 'applicant'
        ? {
            ...section,
            fields: [
              ...(section.fields ?? []),
              {
                key: 'bloodGroup',
                label: 'Blood Group',
                type: 'DROPDOWN',
                enabled: true,
                showInListing: false,
              },
            ],
          }
        : section,
    );
    const effective: EffectiveListConfig = {
      pageKey: 'admission.applications',
      columns: [
        { key: 'fullName', source: 'FORM', visible: true, sequence: 10 },
        { key: 'bloodGroup', source: 'FORM', visible: true, sequence: 20, label: 'Blood Group' },
        { key: 'mobile', source: 'FORM', visible: true, sequence: 30 },
        {
          key: 'status',
          source: 'ENTITY',
          kind: 'status',
          visible: true,
          mandatory: true,
          sequence: 80,
        },
        {
          key: 'step',
          source: 'ENTITY',
          kind: 'step',
          visible: true,
          mandatory: true,
          sequence: 90,
        },
        {
          key: 'updatedAt',
          source: 'ENTITY',
          kind: 'updatedAt',
          visible: true,
          mandatory: true,
          sequence: 100,
        },
      ],
    };
    const cols = resolveListingColumns(form, effective);
    expect(cols.map((c) => c.key)).toEqual([
      'fullName',
      'bloodGroup',
      'mobile',
      'status',
      'step',
      'updatedAt',
    ]);
  });
});
