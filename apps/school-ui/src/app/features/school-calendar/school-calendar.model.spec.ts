import { academicYearFor } from './school-calendar.model';

describe('school-calendar.model (FP-2b)', () => {
  it('defaults academic year to Apr–Mar for the given date', () => {
    expect(academicYearFor(new Date(2026, 11, 5))).toBe('2026-27'); // Dec
    expect(academicYearFor(new Date(2026, 3, 1))).toBe('2026-27'); // Apr
    expect(academicYearFor(new Date(2026, 2, 31))).toBe('2025-26'); // Mar
  });
});
