import { DynamicFormDefinition } from '../../shared/dynamic-form';
import { EffectiveFormLayout } from '../../shared/form-layout';
import {
  applyStudentMasterFormLayout,
  studentMasterHostChromeVisible,
  visibleStudentMasterTabs,
} from './student-master-form-layout.util';

describe('student-master-form-layout.util', () => {
  const systemLayout: EffectiveFormLayout = {
    formKey: 'student_master',
    layoutMode: 'TABS',
    hostChrome: ['house', 'class_picker'],
    tabs: [
      {
        key: 'student',
        label: 'Student',
        sequence: 1,
        visible: true,
        mandatory: true,
        sectionIds: ['main'],
        payload: { hostChrome: ['class_picker'] },
      },
      {
        key: 'profile',
        label: 'Profile',
        sequence: 2,
        visible: true,
        mandatory: true,
        sectionIds: ['profile'],
      },
      {
        key: 'parents',
        label: 'Parents',
        sequence: 3,
        visible: true,
        mandatory: true,
        sectionIds: ['parents'],
      },
      {
        key: 'address',
        label: 'Address',
        sequence: 4,
        visible: true,
        mandatory: true,
        sectionIds: ['address'],
      },
      {
        key: 'government_ids',
        label: 'Government IDs',
        sequence: 5,
        visible: true,
        mandatory: true,
        sectionIds: ['government_ids'],
      },
      {
        key: 'more',
        label: 'More',
        sequence: 6,
        visible: true,
        mandatory: false,
        sectionIds: ['_more'],
      },
    ],
  };

  const baseDefinition: DynamicFormDefinition = {
    formKey: 'student_master',
    layoutMode: 'TABS',
    sections: [
      {
        id: 'main',
        title: 'Student',
        fields: [{ key: 'fullName', label: 'Full Name', type: 'TEXTBOX', mandatory: true }],
      },
      {
        id: 'profile',
        title: 'Profile',
        fields: [{ key: 'gender', label: 'Gender', type: 'DROPDOWN' }],
      },
      {
        id: 'parents',
        title: 'Parents',
        fields: [{ key: 'fatherName', label: 'Father', type: 'TEXTBOX' }],
      },
      {
        id: 'address',
        title: 'Address',
        fields: [{ key: 'city', label: 'City', type: 'TEXTBOX' }],
      },
      {
        id: 'government_ids',
        title: 'Government IDs',
        fields: [{ key: 'aadhaar', label: 'Aadhaar', type: 'TEXTBOX' }],
      },
      {
        id: '_more',
        title: 'More',
        fields: [{ key: 'bloodGroup', label: 'Blood group', type: 'TEXTBOX' }],
      },
    ],
  };

  it('visibleStudentMasterTabs returns six default tabs', () => {
    const tabs = visibleStudentMasterTabs(systemLayout);
    expect(tabs.length).toBe(6);
    expect(tabs[0].key).toBe('student');
    expect(tabs[5].sectionIds).toContain('_more');
  });

  it('applyStudentMasterFormLayout remaps seed sections onto layout tabs', () => {
    const next = applyStudentMasterFormLayout(baseDefinition, systemLayout);
    expect(next.layoutMode).toBe('TABS');
    expect(next.sections?.length).toBe(6);
    expect(next.sections?.[0].id).toBe('student');
    expect(next.sections?.[0].fields?.[0].key).toBe('fullName');
    expect(next.sections?.[5].id).toBe('more');
    expect(next.sections?.[5].fields?.[0].key).toBe('bloodGroup');
  });

  it('applyStudentMasterFormLayout fails soft without layout tabs', () => {
    const next = applyStudentMasterFormLayout(baseDefinition, null);
    expect(next.sections?.[0].id).toBe('main');
    expect(next.sections?.length).toBe(6);
  });

  it('hides More tab when not mandatory and not visible', () => {
    const hiddenMore: EffectiveFormLayout = {
      ...systemLayout,
      tabs: systemLayout.tabs.map((t) =>
        t.key === 'more' ? { ...t, visible: false, mandatory: false } : t,
      ),
    };
    const next = applyStudentMasterFormLayout(baseDefinition, hiddenMore);
    expect(next.sections?.length).toBe(5);
    expect(next.sections?.some((s) => s.id === 'more')).toBeFalse();
  });

  it('studentMasterHostChromeVisible respects tab ownership', () => {
    expect(studentMasterHostChromeVisible('house', null)).toBeTrue();
    expect(studentMasterHostChromeVisible('house', systemLayout)).toBeTrue();
    expect(studentMasterHostChromeVisible('class_picker', systemLayout)).toBeTrue();
  });
});
