import { DynamicFormDefinition } from '../../shared/dynamic-form';
import { EffectiveFormLayout } from '../../shared/form-layout';
import { buildStudentAdmitDefinition } from './student-dynamic-form.util';
import {
  applyAdmitFormLayout,
  resolveAdmitWizardSteps,
  sectionVisibleForAdmitLayout,
  visibleFormTabs,
} from './student-form-layout.util';

describe('student-form-layout.util', () => {
  const systemLayout: EffectiveFormLayout = {
    formKey: 'students.admit',
    layoutMode: 'TABS',
    tabs: [
      {
        key: 'student',
        label: 'Student',
        hint: 'Personal and class details',
        sequence: 1,
        visible: true,
        mandatory: true,
        sectionIds: ['personal', 'custom', 'academic'],
      },
      {
        key: 'family_address',
        label: 'Family & address',
        hint: 'Parents, guardian and address',
        sequence: 2,
        visible: true,
        mandatory: true,
        sectionIds: ['family', 'address'],
      },
      {
        key: 'documents_fees',
        label: 'Documents & fees',
        hint: 'Extras, documents, fees and transport',
        sequence: 3,
        visible: true,
        mandatory: true,
        sectionIds: ['additional', 'fees'],
      },
    ],
  };

  it('resolveAdmitWizardSteps returns three default tabs', () => {
    const steps = resolveAdmitWizardSteps(systemLayout);
    expect(steps.length).toBe(3);
    expect(steps[0].label).toBe('Student');
    expect(steps[1].label).toBe('Family & address');
    expect(steps[2].label).toBe('Documents & fees');
    expect(steps[0].sectionIds).toContain('personal');
    expect(steps[2].sectionIds).toContain('fees');
  });

  it('sectionVisibleForAdmitLayout maps wizard steps to section clusters', () => {
    expect(sectionVisibleForAdmitLayout('wizard', 1, 'personal', systemLayout)).toBeTrue();
    expect(sectionVisibleForAdmitLayout('wizard', 1, 'family', systemLayout)).toBeFalse();
    expect(sectionVisibleForAdmitLayout('wizard', 2, 'address', systemLayout)).toBeTrue();
    expect(sectionVisibleForAdmitLayout('wizard', 3, 'fees', systemLayout)).toBeTrue();
    expect(sectionVisibleForAdmitLayout('full', 1, 'family', systemLayout)).toBeTrue();
  });

  it('applyAdmitFormLayout uses TABS for full mode and merges tab sections', () => {
    const base = buildStudentAdmitDefinition('full');
    const next = applyAdmitFormLayout(base, 'full', 1, systemLayout);
    expect(next.layoutMode).toBe('TABS');
    expect(next.sections?.length).toBe(3);
    expect(next.sections?.[0].id).toBe('student');
    expect(next.sections?.[0].title).toBe('Student');
    expect((next.sections?.[0].fields || []).some((f) => f.key === 'firstName')).toBeTrue();
    expect((next.sections?.[0].fields || []).some((f) => f.key === 'admissionDate')).toBeTrue();
  });

  it('applyAdmitFormLayout filters wizard to active tab only', () => {
    const base = buildStudentAdmitDefinition('full');
    const next = applyAdmitFormLayout(base, 'wizard', 2, systemLayout);
    expect(next.layoutMode).toBe('SINGLE');
    expect(next.sections?.length).toBe(1);
    expect(next.sections?.[0].id).toBe('family_address');
    expect((next.sections?.[0].fields || []).some((f) => f.key === 'fatherName')).toBeTrue();
    expect((next.sections?.[0].fields || []).some((f) => f.key === 'firstName')).toBeFalse();
  });

  it('applyAdmitFormLayout fail-soft leaves definition unchanged without tabs', () => {
    const base: DynamicFormDefinition = buildStudentAdmitDefinition('full');
    const next = applyAdmitFormLayout(base, 'full', 1, null);
    expect(next).toEqual(base);
    expect(visibleFormTabs(null).length).toBe(3);
  });
});
