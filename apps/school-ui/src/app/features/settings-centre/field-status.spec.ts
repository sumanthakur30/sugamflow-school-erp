import { SettingFieldDef } from './settings-form.util';
import { FIELD_STATUS, NOT_IN_USE_LABEL, fieldStatus, isNotYetInUse, notInUseExplanation } from './field-status';
import { controlKind } from '../../shared/settings/settings-controls';
import catalog from './testdata/settings-field-catalog.json';

const modules = Object.fromEntries(
  Object.entries(catalog as Record<string, SettingFieldDef[]>).filter(([, fields]) => fields.length > 0),
);

describe('field status', () => {
  it('covers every field in the real settings catalog and nothing else', () => {
    for (const [moduleKey, fields] of Object.entries(modules)) {
      for (const f of fields) {
        expect(fieldStatus(moduleKey, f.key) !== undefined).toBeTrue();
      }
      expect(Object.keys(FIELD_STATUS[moduleKey] ?? {}).sort()).toEqual(fields.map((f) => f.key).sort());
    }
    expect(Object.keys(FIELD_STATUS).sort()).toEqual(Object.keys(modules).sort());
  });

  it('flags fields that nothing in the system uses yet', () => {
    expect(isNotYetInUse('ai', 'assistantEnabled') || isNotYetInUse('communication', 'smsEnabled')).toBeTrue();
    expect(NOT_IN_USE_LABEL).toBe('Not yet in use');
  });

  it('does not flag fields other screens use', () => {
    expect(isNotYetInUse('fee', 'lateFeePerDay')).toBeFalse();
  });

  it('shows no explanation for fields that are in use', () => {
    expect(notInUseExplanation('fee', 'lateFeePerDay')).toBe('');
    const flagged = Object.entries(FIELD_STATUS).flatMap(([m, f]) => Object.keys(f).filter((k) => isNotYetInUse(m, k)).map((k) => [m, k]));
    expect(flagged.length).toBeGreaterThan(0);
    for (const [m, k] of flagged) {
      expect(notInUseExplanation(m, k).length).toBeGreaterThan(20);
    }
  });
});

describe('real catalog control choice', () => {
  const all = Object.entries(modules).flatMap(([m, fields]) => fields.map((f) => ({ m, f })));

  it('gives every boolean a toggle and every number an input or dropdown', () => {
    for (const { f } of all) {
      const kind = controlKind(f, f.defaultValue);
      if (f.type === 'BOOLEAN') expect(kind).toBe('toggle');
      if (f.type === 'NUMBER') expect(kind === 'number' || kind === 'number-select').toBeTrue();
    }
  });

  it('uses a time picker for attendance clock times and a list control for every list', () => {
    const times = all.filter(({ m, f }) => m === 'attendance' && f.pattern && controlKind(f, f.defaultValue) === 'time');
    expect(times.length).toBeGreaterThan(0);
    for (const { f } of all.filter(({ f }) => f.type === 'LIST')) {
      const kind = controlKind(f, f.defaultValue);
      expect(kind === 'multi-select' || kind === 'tags').toBeTrue();
    }
  });
});
