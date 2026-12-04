import { CustomFieldDef } from '../custom-fields/custom-field.util';
import { customFieldRows, isCustomAnswerKey } from './student-custom-fields.util';

const def = (over: Partial<CustomFieldDef>): CustomFieldDef => ({
  key: 'field',
  label: 'Field',
  type: 'TEXT',
  ...over,
});

describe('customFieldRows', () => {
  it('uses the definition label and orders by sortOrder', () => {
    const rows = customFieldRows(
      [def({ key: 'b', label: 'Second', sortOrder: 2 }), def({ key: 'a', label: 'First', sortOrder: 1 })],
      { cf_a: 'one', cf_b: 'two' },
    );
    expect(rows.map((r) => r.label)).toEqual(['First', 'Second']);
    expect(rows[0].value).toBe('one');
  });

  it('skips fields without a value', () => {
    const rows = customFieldRows([def({ key: 'a' }), def({ key: 'b' })], { cf_a: 'x', cf_b: '' });
    expect(rows.length).toBe(1);
  });

  it('keeps masked values masked and flags them', () => {
    const rows = customFieldRows([def({ key: 'aadhaar', label: 'Aadhaar', type: 'AADHAAR' })], {
      cf_aadhaar: '********1234',
    });
    expect(rows[0].value).toBe('********1234');
    expect(rows[0].masked).toBeTrue();
    expect(rows[0].sensitive).toBeTrue();
  });

  it('formats yes/no and multi select values', () => {
    const rows = customFieldRows(
      [def({ key: 'bus', label: 'Bus', type: 'YES_NO' }), def({ key: 'hobby', label: 'Hobby', type: 'MULTI_SELECT' })],
      { cf_bus: true, cf_hobby: ['Chess', 'Art'] },
    );
    expect(rows[0].value).toBe('Yes');
    expect(rows[1].value).toBe('Chess, Art');
  });

  it('still shows a value whose definition is archived or missing', () => {
    const rows = customFieldRows([], { cf_old_note: 'kept', cf_secret_id: '********9876' });
    expect(rows.map((r) => r.label)).toEqual(['Old note', 'Secret id']);
    expect(rows[1].masked).toBeTrue();
  });

  it('ignores answers that are not custom fields', () => {
    expect(customFieldRows([], { fullName: 'A', rollNo: '3' }).length).toBe(0);
    expect(isCustomAnswerKey('cf_x')).toBeTrue();
    expect(isCustomAnswerKey('rollNo')).toBeFalse();
  });

  it('handles missing answers', () => {
    expect(customFieldRows([def({ key: 'a' })], null).length).toBe(0);
  });
});
