import {
  SettingFieldDef,
  buildSettingsPayload,
  changedKeys,
  currentValue,
  diffSettings,
  formatIst,
  groupFields,
  resetToDefaults,
  textToList,
  validateAll,
  validateField,
} from './settings-form.util';

const field = (over: Partial<SettingFieldDef>): SettingFieldDef => ({
  moduleKey: 'admission',
  key: 'k',
  label: 'Label',
  type: 'TEXT',
  ...over,
});

describe('validateField', () => {
  it('accepts a number inside its range and rejects one outside', () => {
    const f = field({ type: 'NUMBER', min: 1, max: 8 });
    expect(validateField(f, 4)).toBe('');
    expect(validateField(f, 0)).toContain('at least 1');
    expect(validateField(f, 9)).toContain('at most 8');
    expect(validateField(f, 'x')).toBe('Must be a number');
  });

  it('enforces an integer option set for numbers', () => {
    const f = field({ type: 'NUMBER', options: ['0', '2', '4'] });
    expect(validateField(f, 2)).toBe('');
    expect(validateField(f, 3)).toContain('one of 0, 2, 4');
  });

  it('checks text length and pattern', () => {
    const f = field({ maxLength: 4, pattern: '[A-Z]*' });
    expect(validateField(f, 'ABCD')).toBe('');
    expect(validateField(f, 'ABCDE')).toContain('at most 4');
    expect(validateField(field({ pattern: '[A-Z]*' }), 'abc')).toBe('Has an invalid format');
  });

  it('requires a choice to be one of its options', () => {
    const f = field({ type: 'CHOICE', options: ['A', 'B'] });
    expect(validateField(f, 'A')).toBe('');
    expect(validateField(f, 'C')).toContain('one of A, B');
  });

  it('requires a boolean and a list of text', () => {
    expect(validateField(field({ type: 'BOOLEAN' }), true)).toBe('');
    expect(validateField(field({ type: 'BOOLEAN' }), 'yes')).not.toBe('');
    expect(validateField(field({ type: 'LIST' }), ['a', 'b'])).toBe('');
    expect(validateField(field({ type: 'LIST' }), [1])).not.toBe('');
  });

  it('rejects an empty value', () => {
    expect(validateField(field({}), null)).toBe('A value is required');
  });
});

describe('validateAll', () => {
  it('only reports keys that are in the edited values', () => {
    const fields = [field({ key: 'a', type: 'NUMBER', min: 1 }), field({ key: 'b', type: 'NUMBER', min: 1 })];
    expect(validateAll(fields, { a: 0 })).toEqual({ a: 'Must be at least 1' });
  });
});

describe('changedKeys and buildSettingsPayload', () => {
  const fields = [
    field({ key: 'prefix', defaultValue: 'ADM' }),
    field({ key: 'width', type: 'NUMBER', defaultValue: 4 }),
    field({ key: 'flags', type: 'LIST', defaultValue: [] }),
  ];

  it('compares against the stored value, or the default when nothing is stored', () => {
    expect(changedKeys(fields, {}, { prefix: 'ADM', width: 4, flags: [] })).toEqual([]);
    expect(changedKeys(fields, {}, { prefix: 'HCP' })).toEqual(['prefix']);
    expect(changedKeys(fields, { width: 6 }, { width: 6 })).toEqual([]);
  });

  it('treats lists as equal regardless of order', () => {
    expect(changedKeys(fields, { flags: ['a', 'b'] }, { flags: ['b', 'a'] })).toEqual([]);
    expect(changedKeys(fields, { flags: ['a'] }, { flags: ['a', 'b'] })).toEqual(['flags']);
  });

  it('keeps every stored key the form does not know about', () => {
    const stored = { prefix: 'ADM', formTemplate: { layout: 'wide' }, legacy: 1 };
    const out = buildSettingsPayload(fields, stored, { prefix: 'HCP', width: 4 });
    expect(out).toEqual({ prefix: 'HCP', formTemplate: { layout: 'wide' }, legacy: 1 });
  });

  it('does not add default keys that were not edited', () => {
    expect(buildSettingsPayload(fields, { prefix: 'ADM' }, { prefix: 'ADM', width: 4 })).toEqual({ prefix: 'ADM' });
  });
});

describe('currentValue and resetToDefaults', () => {
  it('falls back to the default for a missing or null value', () => {
    const f = field({ key: 'a', defaultValue: 'x' });
    expect(currentValue(f, {})).toBe('x');
    expect(currentValue(f, { a: null })).toBe('x');
    expect(currentValue(f, { a: 'y' })).toBe('y');
  });

  it('copies list defaults so editing one does not change the catalog', () => {
    const defs = [field({ key: 'l', type: 'LIST', defaultValue: ['a'] })];
    const reset = resetToDefaults(defs);
    (reset['l'] as string[]).push('b');
    expect(defs[0].defaultValue).toEqual(['a']);
  });
});

describe('groupFields', () => {
  it('keeps first-seen group order and names ungrouped fields General', () => {
    const groups = groupFields([
      field({ key: 'a', group: 'Numbers' }),
      field({ key: 'b' }),
      field({ key: 'c', group: 'Numbers' }),
    ]);
    expect(groups.map((g) => g.group)).toEqual(['Numbers', 'General']);
    expect(groups[0].fields.map((f) => f.key)).toEqual(['a', 'c']);
  });
});

describe('textToList', () => {
  it('splits on commas and new lines and drops blanks', () => {
    expect(textToList('a, b\n c,, ')).toEqual(['a', 'b', 'c']);
  });
});

describe('diffSettings', () => {
  const fields = [
    field({ key: 'on', label: 'Switch', type: 'BOOLEAN' }),
    field({ key: 'name', label: 'Name' }),
  ];

  it('lists only the typed fields that differ, in plain words', () => {
    const diffs = diffSettings(fields, { on: false, name: 'A' }, { on: true, name: 'A' });
    expect(diffs).toEqual([{ key: 'on', label: 'Switch', before: 'Off', after: 'On' }]);
  });

  it('reports a field that was not set before', () => {
    const diffs = diffSettings(fields, null, { name: 'B' });
    expect(diffs.map((d) => d.before)).toEqual(['Not set']);
  });
});

describe('formatIst', () => {
  it('renders in Indian Standard Time regardless of the machine zone', () => {
    const text = formatIst('2026-12-04T00:00:00Z');
    expect(text).toContain('IST');
    expect(text).toContain('5:30');
  });

  it('returns an empty string for nothing', () => {
    expect(formatIst(null)).toBe('');
  });
});
