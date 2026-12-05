import {
  answersAreValid,
  flattenFields,
  looksLikeMobileKey,
  validateAnswers,
  validateFieldValue,
} from './dynamic-form-validators';
import { blankAnswers, compactAnswers, mergeAnswers } from './dynamic-form-answers';
import { DynamicFormField } from './dynamic-form.models';
import { listFieldTypes } from './field-type-registry';

const field = (over: Partial<DynamicFormField>): DynamicFormField => ({
  key: 'field',
  label: 'Field',
  type: 'TEXTBOX',
  ...over,
});

describe('dynamic-form-validators', () => {
  it('enforces mandatory across value kinds', () => {
    expect(validateFieldValue(field({ mandatory: true }), '')).toBe('Field is required');
    expect(validateFieldValue(field({ type: 'CHECKBOX', mandatory: true }), false)).toBe(
      'Field is required',
    );
    expect(validateFieldValue(field({ type: 'CHECKBOX', mandatory: true }), true)).toBe('');
    expect(validateFieldValue(field({ type: 'MULTI_SELECT', mandatory: true }), [])).toBe(
      'Field is required',
    );
    expect(validateFieldValue(field({ type: 'IMAGE', mandatory: true }), '')).toBe(
      'Field is required',
    );
    expect(
      validateFieldValue(field({ type: 'IMAGE', mandatory: true }), 'data:image/png;base64,abc'),
    ).toBe('');
  });

  it('checks email, phone, number, date and options', () => {
    expect(validateFieldValue(field({ type: 'EMAIL' }), 'a@b.in')).toBe('');
    expect(validateFieldValue(field({ type: 'EMAIL' }), 'nope')).toBe('Enter a valid email address');
    expect(validateFieldValue(field({ type: 'PHONE' }), '+91 98765 43210')).toBe('');
    expect(validateFieldValue(field({ type: 'PHONE' }), '12')).toBe(
      'Field must be a valid phone number',
    );
    expect(validateFieldValue(field({ type: 'PHONE', key: 'mobile' }), '1234567')).toContain(
      '10-digit',
    );
    expect(validateFieldValue(field({ type: 'NUMBER' }), '3')).toBe('');
    expect(validateFieldValue(field({ type: 'NUMBER' }), 'x')).toBe('Field must be a number');
    expect(validateFieldValue(field({ type: 'NUMBER', minValue: 1, maxValue: 5 }), '9')).toBe(
      'Field must be at most 5',
    );
    expect(validateFieldValue(field({ type: 'DATE' }), '2020-02-29')).toBe('');
    expect(validateFieldValue(field({ type: 'DATE' }), '2021-02-29')).toContain('valid date');
    expect(
      validateFieldValue(field({ type: 'DROPDOWN', options: ['A', 'B'] }), 'A'),
    ).toBe('');
    expect(
      validateFieldValue(field({ type: 'DROPDOWN', options: ['A', 'B'] }), 'C'),
    ).toContain('listed options');
    expect(
      validateFieldValue(field({ type: 'MULTI_SELECT', options: ['Art'] }), ['Art']),
    ).toBe('');
    expect(
      validateFieldValue(field({ type: 'MULTI_SELECT', options: ['Art'] }), ['Golf']),
    ).toContain('not listed');
  });

  it('applies aadhaar and pattern heuristics', () => {
    expect(validateFieldValue(field({ key: 'aadhaar' }), '1234')).toContain('12 digits');
    expect(validateFieldValue(field({ key: 'aadhaar' }), '123456789012')).toBe('');
    expect(validateFieldValue(field({ pattern: '[A-Z]{2}\\d' }), 'AB1')).toBe('');
    expect(validateFieldValue(field({ pattern: '[A-Z]{2}\\d' }), 'ab1')).toContain('expected format');
  });

  it('skips disabled fields and aggregates answer errors', () => {
    const fields = [
      field({ key: 'name', mandatory: true }),
      field({ key: 'hidden', mandatory: true, enabled: false }),
      field({ key: 'email', type: 'EMAIL', label: 'Email' }),
    ];
    const errors = validateAnswers(fields, { name: '', email: 'bad', hidden: '' });
    expect(errors['name']).toBe('Field is required');
    expect(errors['email']).toBe('Enter a valid email address');
    expect(Object.prototype.hasOwnProperty.call(errors, 'hidden')).toBeFalse();
    expect(answersAreValid(fields, { name: 'Ada', email: 'a@b.in' })).toBeTrue();
  });

  it('flattens sections and recognizes mobile keys', () => {
    expect(
      flattenFields([
        { fields: [field({ key: 'a' })] },
        { fields: [field({ key: 'b' })] },
      ]).map((f) => f.key),
    ).toEqual(['a', 'b']);
    expect(looksLikeMobileKey('guardianMobile')).toBeTrue();
    expect(looksLikeMobileKey('fullName')).toBeFalse();
  });
});

describe('dynamic-form-answers', () => {
  it('builds, merges and compacts answer bags', () => {
    const fields = [
      field({ key: 'fullName', type: 'TEXTBOX' }),
      field({ key: 'docs', type: 'CHECKBOX' }),
      field({ key: 'tags', type: 'MULTI_SELECT' }),
      field({ key: 'off', type: 'TEXTBOX', enabled: false }),
    ];
    const blank = blankAnswers(fields);
    expect(blank['fullName']).toBe('');
    expect(blank['docs']).toBe(false);
    expect(blank['tags']).toEqual([]);
    expect(Object.prototype.hasOwnProperty.call(blank, 'off')).toBeFalse();

    const merged = mergeAnswers(fields, { fullName: 'Ada', docs: true, extra: 'keep' });
    expect(merged['fullName']).toBe('Ada');
    expect(merged['docs']).toBe(true);
    expect(merged['extra']).toBe('keep');

    const compact = compactAnswers(fields, {
      fullName: 'Ada',
      docs: false,
      tags: [],
      off: 'nope',
      noise: '  ',
    });
    expect(compact).toEqual({ fullName: 'Ada', docs: false });
  });

  it('covers every registry type with a default empty value', () => {
    for (const type of listFieldTypes()) {
      const answers = blankAnswers([field({ key: type.toLowerCase(), type })]);
      expect(Object.prototype.hasOwnProperty.call(answers, type.toLowerCase())).toBeTrue();
    }
  });
});
