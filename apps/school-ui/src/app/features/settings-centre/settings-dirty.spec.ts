import { SettingFieldDef } from './settings-form.util';
import { countChangedFields, countUnsaved } from './settings-dirty';
import { saveErrorMessage, savedMessage } from './settings-save-messages';
import { saveBarView } from '../../shared/settings/settings-view';
import { carryLayoutQuery } from './settings-rollout';

const fields: SettingFieldDef[] = [
  { moduleKey: 'fee', key: 'lateFeePerDay', label: 'Late fee per day', type: 'NUMBER', defaultValue: 0 },
  { moduleKey: 'fee', key: 'gstEnabled', label: 'Apply GST', type: 'BOOLEAN', defaultValue: false },
  { moduleKey: 'fee', key: 'receiptPrefix', label: 'Receipt prefix', type: 'TEXT', defaultValue: 'RCPT' },
];

const stored = { settings: { lateFeePerDay: 10, gstEnabled: false, receiptPrefix: 'RCPT' }, disableMode: 'HIDE_NAV_READ_HISTORY' };

describe('unsaved change count', () => {
  it('is zero for an untouched page', () => {
    expect(countUnsaved([{ fields, stored, edited: {} }])).toBe(0);
    expect(countUnsaved([{ fields, stored, edited: { lateFeePerDay: 10, gstEnabled: false } }])).toBe(0);
  });

  it('counts each changed field once', () => {
    expect(countUnsaved([{ fields, stored, edited: { lateFeePerDay: 25 } }])).toBe(1);
    expect(countUnsaved([{ fields, stored, edited: { lateFeePerDay: 25, gstEnabled: true, receiptPrefix: 'SCH' } }])).toBe(3);
  });

  it('drops back to zero when a value is typed back to what is stored', () => {
    expect(countUnsaved([{ fields, stored, edited: { lateFeePerDay: 25 } }])).toBe(1);
    expect(countUnsaved([{ fields, stored, edited: { lateFeePerDay: 10 } }])).toBe(0);
  });

  it('uses the field default for keys that were never stored', () => {
    const empty = { settings: {}, disableMode: undefined };
    expect(countUnsaved([{ fields, stored: empty, edited: { receiptPrefix: 'RCPT' } }])).toBe(0);
    expect(countUnsaved([{ fields, stored: empty, edited: { receiptPrefix: 'SCH' } }])).toBe(1);
  });

  it('counts the module switch and the disable mode', () => {
    expect(countUnsaved([{ fields, stored, edited: { enabled: false } }])).toBe(1);
    expect(countUnsaved([{ fields, stored, edited: { enabled: true } }])).toBe(0);
    expect(countUnsaved([{ fields, stored, edited: { enabled: false, disableMode: 'HARD_BLOCK' } }])).toBe(2);
    expect(countUnsaved([{ fields, stored, edited: { disableMode: 'HIDE_NAV_READ_HISTORY' } }])).toBe(0);
  });

  it('adds up across modules', () => {
    const other = { settings: { x: 1 } };
    const f2: SettingFieldDef[] = [{ moduleKey: 'm2', key: 'x', label: 'X', type: 'NUMBER', defaultValue: 0 }];
    expect(
      countUnsaved([
        { fields, stored, edited: { lateFeePerDay: 11 } },
        { fields: f2, stored: other, edited: { x: 2 } },
      ]),
    ).toBe(2);
  });

  it('counts per group for the section header', () => {
    expect(countChangedFields(fields.slice(0, 2), stored.settings, { lateFeePerDay: 25, receiptPrefix: 'SCH' })).toBe(1);
  });
});

describe('failed save', () => {
  const edited = { lateFeePerDay: 25, receiptPrefix: 'SCH' };

  it('uses the server message exactly as sent', () => {
    expect(saveErrorMessage({ error: { message: 'Late fee per day must be between 0 and 500.' } })).toBe(
      'Late fee per day must be between 0 and 500.',
    );
  });

  it('falls back to a generic prompt when the server sent no message', () => {
    expect(saveErrorMessage({})).toBe('Not saved. Check the values and try again.');
    expect(saveErrorMessage(null)).toBe('Not saved. Check the values and try again.');
    expect(saveErrorMessage({ error: {} })).toBe('Not saved. Check the values and try again.');
  });

  it('leaves the entered values counted as unsaved, so Save can be pressed again', () => {
    const before = countUnsaved([{ fields, stored, edited }]);
    const message = saveErrorMessage({ error: { message: 'Nope' } });
    const after = countUnsaved([{ fields, stored, edited }]);
    expect(after).toBe(before);
    const bar = saveBarView({ editable: true, unsavedCount: after, saving: false, hasErrors: false, saveError: message, saveMessage: '' });
    expect(bar.statusKind).toBe('error');
    expect(bar.statusText).toBe('Nope');
    expect(bar.saveDisabled).toBe(false);
    expect(bar.cancelDisabled).toBe(false);
  });

  it('words the saved message by how many groups were written', () => {
    expect(savedMessage(1)).toBe('Saved. This applies to new activity straight away.');
    expect(savedMessage(3)).toBe('Saved 3 settings groups.');
  });
});

describe('layout choice carried between category pages', () => {
  const q = (s: string) => new URLSearchParams(s);
  it('keeps ?legacy=1 and ?v2=1 on category links', () => {
    expect(carryLayoutQuery('/admin/settings/fee', q('legacy=1'))).toBe('/admin/settings/fee?legacy=1');
    expect(carryLayoutQuery('/admin/settings/fee', q('v2=1'))).toBe('/admin/settings/fee?v2=1');
    expect(carryLayoutQuery('/admin/settings/fee#fee-x', q('legacy=1'))).toBe('/admin/settings/fee?legacy=1#fee-x');
    expect(carryLayoutQuery('/admin/settings/fee?a=b', q('legacy=1'))).toBe('/admin/settings/fee?a=b&legacy=1');
  });
  it('leaves other URLs and plain visits alone', () => {
    expect(carryLayoutQuery('/admin/settings/fee', q(''))).toBe('/admin/settings/fee');
    expect(carryLayoutQuery('/admin/audit', q('legacy=1'))).toBe('/admin/audit');
    expect(carryLayoutQuery('/admin/settings/fee', q('legacy=0'))).toBe('/admin/settings/fee');
  });
});
