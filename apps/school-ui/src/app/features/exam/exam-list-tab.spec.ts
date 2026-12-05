import { parseExamListTab } from './exam-list-tab';

describe('parseExamListTab', () => {
  it('accepts the three Exams desk tabs', () => {
    expect(parseExamListTab('sheets')).toBe('sheets');
    expect(parseExamListTab('class')).toBe('class');
    expect(parseExamListTab('student')).toBe('student');
  });

  it('is case-insensitive and trims', () => {
    expect(parseExamListTab(' Student ')).toBe('student');
  });

  it('rejects unknown values', () => {
    expect(parseExamListTab(null)).toBe(null);
    expect(parseExamListTab('')).toBe(null);
    expect(parseExamListTab('approvals')).toBe(null);
  });
});
