import {
  deriveSessionRange,
  formatSessionRangeLabel,
  normalizeSchoolMonths,
  orderedSchoolMonths,
} from './school-profile.model';

describe('school-profile.model', () => {
  it('normalizes months and keeps Apr–Mar order', () => {
    expect(normalizeSchoolMonths([3, 4, 4, 99])).toEqual([3, 4]);
    expect(orderedSchoolMonths([3, 4, 12])).toEqual([4, 12, 3]);
  });

  it('derives Apr–Mar range from session key', () => {
    const range = deriveSessionRange('2026-27', [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]);
    expect(range).toEqual({
      startDate: '2026-04-01',
      endDate: '2027-03-31',
      sessionStartMonth: 4,
    });
    expect(formatSessionRangeLabel(range!.startDate, range!.endDate)).toContain('01 Apr 2026');
  });
});
