import {
  BULK_EDIT_COLUMNS,
  buildBulkPatch,
  isBulkChange,
  nextRowIndex,
  normalizeBulkValue,
} from './student-bulk-edit.util';

const col = (key: string) => BULK_EDIT_COLUMNS.find((c) => c.key === key)!;

describe('bulk edit columns', () => {
  it('covers SR, admission, roll, APAAR, PEN, Samagra and transport stop', () => {
    expect(BULK_EDIT_COLUMNS.map((c) => c.key)).toEqual([
      'schoolStudentId',
      'admissionNo',
      'rollNo',
      'apaarId',
      'penNumber',
      'samagraId',
      'transportStop',
    ]);
  });
});

describe('normalizeBulkValue', () => {
  it('trims and uppercases identity numbers', () => {
    expect(normalizeBulkValue(col('penNumber'), '  ab12 ')).toBe('AB12');
    expect(normalizeBulkValue(col('apaarId'), 'x1')).toBe('X1');
  });

  it('keeps case for free text and treats null as empty', () => {
    expect(normalizeBulkValue(col('transportStop'), ' Main Gate ')).toBe('Main Gate');
    expect(normalizeBulkValue(col('rollNo'), null)).toBe('');
  });

  it('caps length', () => {
    expect(normalizeBulkValue(col('rollNo'), 'x'.repeat(50)).length).toBe(20);
  });
});

describe('isBulkChange', () => {
  it('ignores whitespace and case-only differences for upper-cased fields', () => {
    expect(isBulkChange(col('penNumber'), 'AB12', ' ab12 ')).toBeFalse();
    expect(isBulkChange(col('rollNo'), '5', '6')).toBeTrue();
    expect(isBulkChange(col('rollNo'), null, '')).toBeFalse();
  });
});

describe('buildBulkPatch', () => {
  it('sends only the edited key', () => {
    expect(buildBulkPatch(col('rollNo'), ' 12 ')).toEqual({
      answers: { rollNo: '12' },
      reason: 'Bulk spreadsheet edit',
    });
  });
});

describe('nextRowIndex', () => {
  it('moves with arrows and stays in range', () => {
    expect(nextRowIndex(0, 'ArrowDown', 3)).toBe(1);
    expect(nextRowIndex(2, 'ArrowDown', 3)).toBe(2);
    expect(nextRowIndex(0, 'ArrowUp', 3)).toBe(0);
    expect(nextRowIndex(2, 'ArrowUp', 3)).toBe(1);
    expect(nextRowIndex(1, 'Tab', 3)).toBe(1);
    expect(nextRowIndex(0, 'ArrowDown', 0)).toBe(-1);
  });
});
