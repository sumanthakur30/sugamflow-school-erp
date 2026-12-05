import { formatAcademicSessionLabel } from './id-cards.util';

describe('formatAcademicSessionLabel', () => {
  it('expands consecutive year keys', () => {
    expect(formatAcademicSessionLabel('2025-26')).toBe('2025 - 2026');
    expect(formatAcademicSessionLabel('2026-27')).toBe('2026 - 2027');
  });

  it('handles century rollover short years', () => {
    expect(formatAcademicSessionLabel('1999-00')).toBe('1999 - 2000');
  });

  it('passes through blank and free-form labels', () => {
    expect(formatAcademicSessionLabel('')).toBe('—');
    expect(formatAcademicSessionLabel(null)).toBe('—');
    expect(formatAcademicSessionLabel('Summer 2026')).toBe('Summer 2026');
  });
});
