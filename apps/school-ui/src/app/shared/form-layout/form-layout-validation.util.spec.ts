import { DynamicFormDefinition } from '../dynamic-form/dynamic-form.models';
import {
  hiddenTabSectionIds,
  isUiHiddenTab,
  validateFullFormDefinition,
} from './form-layout-validation.util';
import { EffectiveFormLayout } from './form-layout-config.models';

const fullDefinition: DynamicFormDefinition = {
  formKey: 'student_master',
  layoutMode: 'TABS',
  sections: [
    {
      id: 'main',
      title: 'Student',
      fields: [{ key: 'fullName', label: 'Name', type: 'TEXTBOX', mandatory: true }],
    },
    {
      id: '_more',
      title: 'More',
      fields: [{ key: 'house', label: 'House', type: 'DROPDOWN', mandatory: true }],
    },
  ],
};

describe('form-layout-validation.util (D10)', () => {
  it('still requires mandatory fields from a UI-hidden tab', () => {
    const errors = validateFullFormDefinition(fullDefinition, { fullName: 'Ada' });
    expect(errors['house']).toContain('required');
    expect(errors['fullName'] == null).toBe(true);
  });

  it('respects show-when style blank skip only via visibility rules (enabled fields)', () => {
    const withDisabled: DynamicFormDefinition = {
      ...fullDefinition,
      sections: [
        {
          id: '_more',
          title: 'More',
          fields: [
            { key: 'house', label: 'House', type: 'DROPDOWN', mandatory: true, enabled: false },
          ],
        },
      ],
    };
    expect(validateFullFormDefinition(withDisabled, {})).toEqual({});
  });

  it('lists section ids for UI-hidden non-mandatory tabs', () => {
    const effective: EffectiveFormLayout = {
      formKey: 'student_master',
      tabs: [
        { key: 'student', mandatory: true, visible: true, sectionIds: ['main'] },
        { key: 'more', mandatory: false, visible: false, sectionIds: ['_more'] },
      ],
    };
    expect(hiddenTabSectionIds(effective)).toEqual(['_more']);
    expect(isUiHiddenTab(effective.tabs[1])).toBeTrue();
    expect(isUiHiddenTab(effective.tabs[0])).toBeFalse();
  });
});
