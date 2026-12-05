import { DynamicFormDefinition } from '../../shared/dynamic-form/dynamic-form.models';
import {
  DEFAULT_META_LIST_KEYS,
  resolveListingColumns,
  resolveMetaListColumnKeys,
  resolveRegisterColumnDefs,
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

  it('builds register column defs from the same metadata', () => {
    const cols = resolveRegisterColumnDefs(
      sampleForm({ listColumns: ['admissionNo', 'fullName', 'rollNo'] }),
    );
    expect(cols).toEqual([
      { key: 'admissionNo', label: 'Admission No.' },
      { key: 'fullName', label: 'Student Name' },
      { key: 'rollNo', label: 'Roll No.' },
    ]);
  });
});
