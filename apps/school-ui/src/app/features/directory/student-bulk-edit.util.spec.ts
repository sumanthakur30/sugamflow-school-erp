import {
  BULK_EDIT_COLUMNS,
  applyTransportToRow,
  buildTransportPatch,
  isTransportChange,
  transportSelectionFromRow,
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

describe('transport cell', () => {
  const linked = { transportRouteId: 'r-1', transportRouteKey: 'route_a', transportRoute: 'Route A', transportStop: 'Market' };

  it('the stop column is a route and stop picker', () => {
    expect(col('transportStop').kind).toBe('transport');
  });

  it('reads the selection from the directory row', () => {
    expect(transportSelectionFromRow(linked)).toEqual({
      routeId: 'r-1',
      routeKey: 'route_a',
      routeName: 'Route A',
      stop: 'Market',
    });
  });

  it('a row with only a typed stop keeps that text as its stop', () => {
    const sel = transportSelectionFromRow({ transportStop: 'Main Gate' });
    expect(sel.routeId).toBe('');
    expect(sel.stop).toBe('Main Gate');
  });

  it('only a different route or stop counts as a change', () => {
    const same = transportSelectionFromRow(linked);
    expect(isTransportChange(linked, same)).toBe(false);
    expect(isTransportChange(linked, { ...same, stop: 'Station' })).toBe(true);
    expect(isTransportChange({ transportStop: 'Main Gate' }, { routeId: 'r-1', routeKey: 'route_a', routeName: 'Route A', stop: 'Main Gate' })).toBe(true);
  });

  it('the patch sends the four transport answers', () => {
    const patch = buildTransportPatch(transportSelectionFromRow(linked));
    expect(patch.answers).toEqual({
      transportRouteId: 'r-1',
      transportRoute: 'route_a',
      transportRouteName: 'Route A',
      transportStop: 'Market',
    });
  });

  it('applying a selection updates the row, and applying the old one reverts it', () => {
    const row: any = { ...linked };
    const before = transportSelectionFromRow(row);
    applyTransportToRow(row, { routeId: 'r-2', routeKey: 'route_b', routeName: 'North Route', stop: '' });
    expect(row.transportRoute).toBe('North Route');
    expect(row.transportLinked).toBe(true);
    applyTransportToRow(row, before);
    expect(row.transportStop).toBe('Market');
    expect(row.transportRouteId).toBe('r-1');
  });
});