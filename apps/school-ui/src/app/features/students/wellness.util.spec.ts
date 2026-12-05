import {
  categoryClass,
  draftValid,
  formatOccurredAt,
  recordTypeLabel,
  recordTypesFor,
  statusClass,
  toDateInputValue,
} from './wellness.util';

describe('wellness.util', () => {
  it('returns health types by default and discipline types when selected', () => {
    expect(recordTypesFor('HEALTH').some((row) => row.value === 'INFIRMARY_VISIT')).toBeTrue();
    expect(recordTypesFor('DISCIPLINE').some((row) => row.value === 'INCIDENT')).toBeTrue();
  });

  it('labels known record types', () => {
    expect(recordTypeLabel('WARNING')).toBe('Warning');
    expect(recordTypeLabel('UNKNOWN_TYPE')).toContain('unknown');
  });

  it('maps status and category pills', () => {
    expect(statusClass('OPEN')).toContain('warn');
    expect(statusClass('RESOLVED')).toContain('ok');
    expect(categoryClass('HEALTH')).toContain('info');
    expect(categoryClass('DISCIPLINE')).toContain('warn');
  });

  it('validates create drafts', () => {
    expect(draftValid({})).toBeFalse();
    expect(
      draftValid({
        studentId: 'abc',
        category: 'HEALTH',
        recordType: 'ALLERGY',
        title: 'Peanuts',
      }),
    ).toBeTrue();
  });

  it('formats occurred dates for the desk', () => {
    expect(toDateInputValue('2026-03-05T12:00:00Z')).toBe('2026-03-05');
    expect(formatOccurredAt('')).toBe('—');
    expect(formatOccurredAt('2026-03-05T12:00:00Z')).toContain('2026');
  });
});
