import {
  formatPercentage,
  sortPercentageRows,
  AttendancePercentageRow,
} from './attendance-percentage-report.model';

describe('attendance-percentage-report.model', () => {
  it('sorts low percentage first and puts nulls last', () => {
    const rows: AttendancePercentageRow[] = [
      { studentName: 'Zara', percentage: 95 },
      { studentName: 'Asha', percentage: null },
      { studentName: 'Bina', percentage: 40 },
      { studentName: 'Cara', percentage: 40 },
    ];
    const sorted = sortPercentageRows(rows);
    expect(sorted.map((r) => r.studentName)).toEqual(['Bina', 'Cara', 'Zara', 'Asha']);
  });

  it('formats percentages for display', () => {
    expect(formatPercentage(91.25)).toBe('91.3%');
    expect(formatPercentage(null)).toBe('—');
    expect(formatPercentage(undefined)).toBe('—');
  });
});
