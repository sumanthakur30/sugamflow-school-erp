import {
  CUSTOM_FIELD_TYPES,
  CustomFieldDef,
  buildCustomPayload,
  displayValue,
  isMasked,
  isSensitive,
  isVisible,
  keyFromLabel,
  splitList,
  validateCustomValue,
  validateCustomValues,
  validateDefinition,
} from './custom-field.util';

const def = (over: Partial<CustomFieldDef>): CustomFieldDef => ({
  key: 'field',
  label: 'Field',
  type: 'TEXT',
  ...over,
});

describe('custom field catalog', () => {
  it('lists all 14 types', () => {
    expect(CUSTOM_FIELD_TYPES.length).toBe(14);
    expect(new Set(CUSTOM_FIELD_TYPES.map((t) => t.type)).size).toBe(14);
  });

  it('treats government ids as sensitive unless the definition says otherwise', () => {
    expect(isSensitive(def({ type: 'AADHAAR' }))).toBeTrue();
    expect(isSensitive(def({ type: 'SAMAGRA_ID' }))).toBeTrue();
    expect(isSensitive(def({ type: 'TEXT' }))).toBeFalse();
    expect(isSensitive(def({ type: 'TEXT', sensitive: true }))).toBeTrue();
    expect(isSensitive(def({ type: 'PEN', sensitive: false }))).toBeFalse();
  });
});

describe('validateCustomValue', () => {
  it('enforces required only when empty', () => {
    expect(validateCustomValue(def({ required: true }), '')).toBe('Field is required.');
    expect(validateCustomValue(def({ required: true }), '  ')).toBe('Field is required.');
    expect(validateCustomValue(def({}), '')).toBe('');
  });

  it('checks text length and format rules', () => {
    expect(validateCustomValue(def({ maxLength: 3 }), 'abcd')).toBe('Field must be at most 3 characters.');
    expect(validateCustomValue(def({ pattern: '[A-Z]{2}\\d' }), 'AB1')).toBe('');
    expect(validateCustomValue(def({ pattern: '[A-Z]{2}\\d' }), 'ab1')).toBe('Field does not match the expected format.');
  });

  it('checks numbers against type and range', () => {
    const n = def({ type: 'NUMBER', minValue: 1, maxValue: 5 });
    expect(validateCustomValue(n, '3')).toBe('');
    expect(validateCustomValue(n, '2.5')).toBe('Field must be a whole number.');
    expect(validateCustomValue(n, '9')).toBe('Field must be at most 5.');
    expect(validateCustomValue(n, '0')).toBe('Field must be at least 1.');
    expect(validateCustomValue(def({ type: 'DECIMAL' }), '2.5')).toBe('');
    expect(validateCustomValue(def({ type: 'DECIMAL' }), 'abc')).toBe('Field must be a number.');
  });

  it('checks dates, phone and email', () => {
    expect(validateCustomValue(def({ type: 'DATE' }), '2020-02-29')).toBe('');
    expect(validateCustomValue(def({ type: 'DATE' }), '2021-02-29')).toBe('Field must be a valid date.');
    expect(validateCustomValue(def({ type: 'PHONE' }), '+91 98765 43210')).toBe('');
    expect(validateCustomValue(def({ type: 'PHONE' }), '12')).toBe('Field must be a valid phone number.');
    expect(validateCustomValue(def({ type: 'EMAIL' }), 'a@b.in')).toBe('');
    expect(validateCustomValue(def({ type: 'EMAIL' }), 'nope')).toBe('Field must be a valid email address.');
  });

  it('checks dropdown, multi select and yes/no', () => {
    const dd = def({ type: 'DROPDOWN', options: ['Red', 'Blue'] });
    expect(validateCustomValue(dd, 'Red')).toBe('');
    expect(validateCustomValue(dd, 'Green')).toBe('Field must be one of the listed options.');
    const ms = def({ type: 'MULTI_SELECT', options: ['Art', 'Chess'] });
    expect(validateCustomValue(ms, ['Art'])).toBe('');
    expect(validateCustomValue(ms, ['Golf'])).toBe('Field has an option that is not listed.');
    expect(validateCustomValue(def({ type: 'YES_NO' }), 'yes')).toBe('');
    expect(validateCustomValue(def({ type: 'YES_NO' }), 'maybe')).toBe('Field must be Yes or No.');
  });

  it('checks the four government id formats', () => {
    expect(validateCustomValue(def({ type: 'AADHAAR' }), '1234 5678 9012')).toBe('');
    expect(validateCustomValue(def({ type: 'AADHAAR' }), '1234')).toBe('Field must be a 12 digit Aadhaar number.');
    expect(validateCustomValue(def({ type: 'PEN' }), '12345678901')).toBe('');
    expect(validateCustomValue(def({ type: 'PEN' }), '1234567890')).toBe('Field must be an 11 digit PEN.');
    expect(validateCustomValue(def({ type: 'APAAR' }), '123-456-789-012')).toBe('');
    expect(validateCustomValue(def({ type: 'APAAR' }), '12345678901A')).toBe('Field must be a 12 digit APAAR ID.');
    expect(validateCustomValue(def({ type: 'SAMAGRA_ID' }), '12345678')).toBe('');
    expect(validateCustomValue(def({ type: 'SAMAGRA_ID' }), '123456789')).toBe('');
    expect(validateCustomValue(def({ type: 'SAMAGRA_ID' }), '1234567')).toBe('Field must be an 8 or 9 digit Samagra ID.');
  });

  it('accepts a masked value that came back from the server', () => {
    expect(isMasked('********9012')).toBeTrue();
    expect(validateCustomValue(def({ type: 'AADHAAR' }), '********9012')).toBe('');
  });
});

describe('conditional visibility', () => {
  const busStop = def({ key: 'bus_stop', required: true, visibleWhenKey: 'uses_bus', visibleWhenValues: ['true'] });

  it('hides a field until its trigger matches', () => {
    expect(isVisible(busStop, {})).toBeFalse();
    expect(isVisible(busStop, { uses_bus: false })).toBeFalse();
    expect(isVisible(busStop, { uses_bus: true })).toBeTrue();
    expect(isVisible(busStop, { uses_bus: 'Yes' })).toBeTrue();
  });

  it('does not require hidden fields', () => {
    expect(validateCustomValues([busStop], { uses_bus: false })).toEqual({});
    expect(validateCustomValues([busStop], { uses_bus: true })).toEqual({ bus_stop: 'Field is required.' });
  });

  it('supports multi select triggers', () => {
    const club = def({ key: 'club_note', visibleWhenKey: 'clubs', visibleWhenValues: ['Chess'] });
    expect(isVisible(club, { clubs: ['Art', 'Chess'] })).toBeTrue();
    expect(isVisible(club, { clubs: ['Art'] })).toBeFalse();
  });
});

describe('buildCustomPayload', () => {
  it('drops hidden and blank fields and normalizes ids and booleans', () => {
    const defs = [
      def({ key: 'aadhaar', type: 'AADHAAR' }),
      def({ key: 'uses_bus', type: 'YES_NO' }),
      def({ key: 'bus_stop', visibleWhenKey: 'uses_bus', visibleWhenValues: ['true'] }),
      def({ key: 'note' }),
    ];
    const payload = buildCustomPayload(defs, {
      aadhaar: '1234 5678 9012',
      uses_bus: 'No',
      bus_stop: 'North gate',
      note: '   ',
    });
    expect(payload).toEqual({ aadhaar: '123456789012', uses_bus: false });
  });
});

describe('definition checks', () => {
  it('flags bad keys, missing options, self reference and bad patterns', () => {
    expect(validateDefinition(def({ key: 'Bad Key' }), []).length).toBeGreaterThan(0);
    expect(validateDefinition(def({ key: 'house', type: 'DROPDOWN' }), [])).toContain('Add at least one option.');
    expect(
      validateDefinition(def({ key: 'loop', visibleWhenKey: 'loop', visibleWhenValues: ['x'] }), ['loop']),
    ).toContain('A field cannot depend on itself.');
    expect(validateDefinition(def({ key: 'code', pattern: '([' }), [])).toContain('Format rule is not a valid pattern.');
    expect(validateDefinition(def({ key: 'house', type: 'DROPDOWN', options: ['Red'] }), [])).toEqual([]);
  });

  it('builds keys from labels', () => {
    expect(keyFromLabel('House Name')).toBe('house_name');
    expect(keyFromLabel('1st Rank')).toBe('f_1st_rank');
    expect(splitList('Red, Blue\nRed ,Green')).toEqual(['Red', 'Blue', 'Green']);
  });

  it('formats display values', () => {
    expect(displayValue(def({ type: 'YES_NO' }), true)).toBe('Yes');
    expect(displayValue(def({ type: 'MULTI_SELECT' }), ['A', 'B'])).toBe('A, B');
    expect(displayValue(def({}), '')).toBe('');
  });
});
