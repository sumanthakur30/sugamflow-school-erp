import { DynamicFormDefinition } from '../../shared/dynamic-form';
import { EffectiveFormLayout } from '../../shared/form-layout';
import {
  admissionHostChromeVisible,
  applyAdmissionFormLayout,
  visibleAdmissionTabs,
} from './admission-form-layout.util';

describe('admission-form-layout.util', () => {
  const systemLayout: EffectiveFormLayout = {
    formKey: 'admission_form',
    layoutMode: 'TABS',
    hostChrome: ['paper', 'class_picker'],
    tabs: [
      {
        key: 'applicant',
        label: 'Applicant',
        sequence: 1,
        visible: true,
        mandatory: true,
        sectionIds: ['applicant'],
        payload: { hostChrome: ['class_picker'] },
      },
      {
        key: 'family_ids',
        label: 'Family & IDs',
        sequence: 2,
        visible: true,
        mandatory: true,
        sectionIds: ['guardian', 'government_ids'],
      },
      {
        key: 'documents',
        label: 'Documents',
        sequence: 3,
        visible: true,
        mandatory: true,
        sectionIds: ['documents'],
        payload: { hostChrome: ['paper'] },
      },
    ],
  };

  const baseDefinition: DynamicFormDefinition = {
    formKey: 'admission_form',
    layoutMode: 'SINGLE',
    sections: [
      {
        id: 'applicant',
        title: 'Applicant',
        fields: [{ key: 'fullName', label: 'Full Name', type: 'TEXTBOX', mandatory: true }],
      },
      {
        id: 'government_ids',
        title: 'Government IDs',
        fields: [{ key: 'aadhaar', label: 'Aadhaar', type: 'TEXTBOX' }],
      },
      {
        id: 'guardian',
        title: 'Parent / Guardian',
        fields: [{ key: 'fatherName', label: 'Father', type: 'TEXTBOX' }],
      },
      {
        id: 'documents',
        title: 'Documents',
        fields: [{ key: 'birthCertificate', label: 'Birth certificate', type: 'ATTACHMENT' }],
      },
    ],
  };

  it('visibleAdmissionTabs returns three default tabs', () => {
    const tabs = visibleAdmissionTabs(systemLayout);
    expect(tabs.length).toBe(3);
    expect(tabs[0].label).toBe('Applicant');
    expect(tabs[1].sectionIds).toContain('guardian');
    expect(tabs[2].key).toBe('documents');
  });

  it('applyAdmissionFormLayout stamps TABS and merges Family & IDs', () => {
    const next = applyAdmissionFormLayout(baseDefinition, systemLayout);
    expect(next.layoutMode).toBe('TABS');
    expect(next.sections?.length).toBe(3);
    expect(next.sections?.[0].id).toBe('applicant');
    expect(next.sections?.[1].id).toBe('family_ids');
    expect(next.sections?.[1].title).toBe('Family & IDs');
    const familyKeys = (next.sections?.[1].fields || []).map((f) => f.key);
    expect(familyKeys).toContain('aadhaar');
    expect(familyKeys).toContain('fatherName');
    expect(next.sections?.[2].id).toBe('documents');
  });

  it('applyAdmissionFormLayout fails soft without layout tabs', () => {
    const next = applyAdmissionFormLayout(baseDefinition, null);
    expect(next.layoutMode).toBe('SINGLE');
    expect(next.sections?.length).toBe(4);
  });

  it('admissionHostChromeVisible respects tab payload and fail-soft', () => {
    expect(admissionHostChromeVisible('paper', null)).toBeTrue();
    expect(admissionHostChromeVisible('paper', systemLayout)).toBeTrue();
    expect(admissionHostChromeVisible('class_picker', systemLayout)).toBeTrue();

    const hiddenDocs: EffectiveFormLayout = {
      ...systemLayout,
      tabs: systemLayout.tabs.map((t) =>
        t.key === 'documents' ? { ...t, visible: false, mandatory: false } : t,
      ),
    };
    expect(admissionHostChromeVisible('paper', hiddenDocs)).toBeFalse();
    expect(admissionHostChromeVisible('class_picker', hiddenDocs)).toBeTrue();
  });
});
