import { SettingFieldDef } from '../settings-centre/settings-form.util';
import {
  SettingRow,
  buildSettings,
  deepLinkOf,
  describeValue,
  diffCount,
  diffRows,
  filterRows,
  keyCounts,
  keyOrigin,
  mapServerProblems,
  newRow,
  retypeRow,
  rowProblems,
  rowResult,
  toRows,
} from './module-settings.util';

const FIELDS: SettingFieldDef[] = [
  { moduleKey: 'fee', key: 'lateFeeEnabled', label: 'Charge late fees', type: 'BOOLEAN' },
  { moduleKey: 'fee', key: 'gstRate', label: 'GST rate', type: 'NUMBER', min: 0, max: 28 },
  { moduleKey: 'fee', key: 'prefix', label: 'Receipt prefix', type: 'TEXT', maxLength: 4 },
  { moduleKey: 'fee', key: 'channels', label: 'Reminder channels', type: 'LIST', options: ['SMS', 'EMAIL'] },
];

const STORED: Record<string, unknown> = {
  enabled: true,
  lateFeeEnabled: true,
  gstRate: 18,
  prefix: 'RCPT',
  channels: ['SMS'],
  formKey: 'fee_form',
  retries: 3,
  flags: { a: 1, b: [1, 2], c: null },
  nothing: null,
  mixed: [1, 'two'],
  odd: ['a, b', ' c', ''],
  emptyList: [],
};

describe('module settings: save payload', () => {
  it('writes back exactly what was loaded, for every value type, including unknown keys', () => {
    expect(buildSettings(toRows(STORED))).toEqual(STORED);
  });

  it('keeps list items as they are, even with commas, spaces or blanks', () => {
    const out = buildSettings(toRows(STORED))!;
    expect(out['odd']).toEqual(['a, b', ' c', '']);
  });

  it('keeps the order of keys', () => {
    expect(Object.keys(buildSettings(toRows(STORED))!)).toEqual(Object.keys(STORED));
  });

  it('sends an edit and leaves every other key alone', () => {
    const rows = toRows(STORED);
    rows.find((r) => r.key === 'gstRate')!.value = 12;
    rows.find((r) => r.key === 'formKey')!.text = 'fee_form_v2';
    expect(buildSettings(rows)).toEqual({ ...STORED, gstRate: 12, formKey: 'fee_form_v2' });
  });

  it('drops only the key that was removed', () => {
    const rows = toRows(STORED).filter((r) => r.key !== 'retries');
    const { retries, ...rest } = STORED;
    expect(retries).toBe(3);
    expect(buildSettings(rows)).toEqual(rest);
  });

  it('refuses to build a payload when a value cannot be read', () => {
    const rows = toRows(STORED);
    rows.find((r) => r.key === 'flags')!.text = '{ not json';
    expect(buildSettings(rows)).toBe(null);
  });
});

describe('module settings: type detection and values', () => {
  it('detects each type the way the editor always did', () => {
    const kinds = Object.fromEntries(toRows(STORED).map((r) => [r.key, r.kind]));
    expect(kinds).toEqual({
      enabled: 'boolean',
      lateFeeEnabled: 'boolean',
      gstRate: 'number',
      prefix: 'string',
      channels: 'string[]',
      formKey: 'string',
      retries: 'number',
      flags: 'json',
      nothing: 'json',
      mixed: 'json',
      odd: 'string[]',
      emptyList: 'string[]',
    });
  });

  it('reads a number box: empty is not a number, text is not a number', () => {
    const row = (value: unknown): SettingRow => ({ key: 'n', kind: 'number', value });
    expect(rowResult(row(null)).ok).toBeFalse();
    expect(rowResult(row(Number('abc'))).ok).toBeFalse();
    expect(rowResult(row(0))).toEqual({ ok: true, value: 0 });
  });

  it('reports the JSON parse error instead of throwing', () => {
    const r = rowResult({ key: 'j', kind: 'json', value: null, text: '{' });
    expect(r.ok).toBeFalse();
    expect(!r.ok && r.error.startsWith('Not valid JSON')).toBeTrue();
  });

  it('describes a value briefly for the remove confirmation', () => {
    expect(describeValue({ key: 'a', kind: 'string', value: 'x', text: 'x' })).toBe('"x"');
    expect(describeValue({ key: 'a', kind: 'string', value: 'y'.repeat(300), text: 'y'.repeat(300) }).length).toBe(120);
  });
});

describe('module settings: validation of typed keys', () => {
  it('applies the catalog rules before save, by key', () => {
    const rows = toRows({ gstRate: 99, prefix: 'TOOLONG', lateFeeEnabled: true });
    expect(rowProblems(rows, FIELDS)).toEqual({
      gstRate: 'Must be at most 28',
      prefix: 'Must be at most 4 characters',
    });
  });

  it('does not judge custom keys, only that they can be read', () => {
    const rows = toRows({ custom: 'anything', j: { a: 1 } });
    expect(rowProblems(rows, FIELDS)).toEqual({});
    rows[1].text = '[';
    expect(Object.keys(rowProblems(rows, FIELDS))).toEqual(['j']);
  });

  it('maps server problems ("<label>: <problem>") back to their key', () => {
    expect(mapServerProblems(['GST rate: Must be at most 28', 'Unknown: x'], FIELDS)).toEqual({ gstRate: 'Must be at most 28' });
    expect(mapServerProblems(undefined, FIELDS)).toEqual({});
  });
});

describe('module settings: changes summary', () => {
  it('is empty for untouched rows', () => {
    expect(diffCount(diffRows(STORED, toRows(STORED)))).toBe(0);
  });

  it('lists changed, added and removed keys', () => {
    const rows = toRows(STORED).filter((r) => r.key !== 'retries');
    rows.find((r) => r.key === 'gstRate')!.value = 5;
    rows.find((r) => r.key === 'flags')!.text = '{"a":1,"b":[1,2],"c":null,"d":true}';
    rows.push(newRow('brandNew'));
    expect(diffRows(STORED, rows)).toEqual({ changed: ['gstRate', 'flags'], added: ['brandNew'], removed: ['retries'] });
  });

  it('treats JSON that only changed formatting or key order as unchanged', () => {
    const rows = toRows(STORED);
    rows.find((r) => r.key === 'flags')!.text = '{"c":null,"b":[1,2],"a":1}';
    expect(diffCount(diffRows(STORED, rows))).toBe(0);
  });

  it('counts a value that cannot be read as changed', () => {
    const rows = toRows(STORED);
    rows.find((r) => r.key === 'flags')!.text = '{';
    expect(diffRows(STORED, rows).changed).toEqual(['flags']);
  });
});

describe('module settings: search, filters and counts', () => {
  const rows = toRows(STORED);
  const base = { fields: FIELDS, changed: new Set<string>(['gstRate']) as ReadonlySet<string> };

  it('matches the key, the catalog label or the value text', () => {
    expect(filterRows(rows, { ...base, query: 'retries', show: 'all' }).map((r) => r.key)).toEqual(['retries']);
    expect(filterRows(rows, { ...base, query: 'late fees', show: 'all' }).map((r) => r.key)).toEqual(['lateFeeEnabled']);
    expect(filterRows(rows, { ...base, query: 'fee_form', show: 'all' }).map((r) => r.key)).toEqual(['formKey']);
  });

  it('filters typed, custom and changed keys', () => {
    expect(filterRows(rows, { ...base, query: '', show: 'typed' }).map((r) => r.key)).toEqual(['lateFeeEnabled', 'gstRate', 'prefix', 'channels']);
    expect(filterRows(rows, { ...base, query: '', show: 'custom' }).map((r) => r.key)).toContain('formKey');
    expect(filterRows(rows, { ...base, query: '', show: 'custom' }).map((r) => r.key)).not.toContain('enabled');
    expect(filterRows(rows, { ...base, query: '', show: 'changed' }).map((r) => r.key)).toEqual(['gstRate']);
  });

  it('counts typed, platform and custom keys', () => {
    expect(keyCounts(rows, FIELDS)).toEqual({ typed: 4, platform: 1, custom: 7 });
    expect(keyOrigin('notes', new Set())).toBe('platform');
  });
});

describe('module settings: new keys and deep links', () => {
  it('starts a new key empty and lets its type change before it is saved', () => {
    const r = newRow('k');
    expect(r).toEqual({ key: 'k', kind: 'string', value: '', text: '', isNew: true });
    expect(retypeRow(r, 'boolean')).toEqual({ key: 'k', kind: 'boolean', value: false, isNew: true });
    expect(rowResult(retypeRow(r, 'number')).ok).toBeFalse();
    expect(rowResult(retypeRow(r, 'string[]'))).toEqual({ ok: true, value: [] });
  });

  it('reads ?module= and ?key=', () => {
    const params = new URLSearchParams('module=attendance&key=lockWindowMinutes');
    expect(deepLinkOf(params)).toEqual({ module: 'attendance', key: 'lockWindowMinutes' });
    expect(deepLinkOf(new URLSearchParams(''))).toEqual({ module: '', key: '' });
  });
});
