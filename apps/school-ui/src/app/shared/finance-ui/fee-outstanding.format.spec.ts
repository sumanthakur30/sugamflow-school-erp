import {
  classSectionOf,
  formatDueDate,
  formatOutstandingAmount,
  humanizeFeeStatus,
} from './fee-outstanding.format';

describe('fee outstanding formatters (FF-3 / D4)', () => {
  it('formats amounts as INR with Indian grouping', () => {
    expect(formatOutstandingAmount(5000)).toBe('₹5,000');
    expect(formatOutstandingAmount(184340)).toBe('₹1,84,340');
    expect(formatOutstandingAmount(null)).toBe('—');
    expect(formatOutstandingAmount('')).toBe('—');
  });

  it('reads class from classSection then classApplied on answers', () => {
    expect(classSectionOf({ classSection: '8-A' })).toBe('8-A');
    expect(classSectionOf({ answers: { classSection: '7-B' } })).toBe('7-B');
    expect(classSectionOf({ answers: { classApplied: 'Grade 8' } })).toBe('Grade 8');
    expect(
      classSectionOf({
        classSection: '',
        answers: { classSection: '', classApplied: '10-A' },
      }),
    ).toBe('10-A');
    expect(classSectionOf({ answers: {} })).toBe('—');
  });

  it('formats dueDate for clerks and dashes blanks', () => {
    expect(formatDueDate('2026-04-01')).toBe('1 Apr 2026');
    expect(formatDueDate(null)).toBe('—');
    expect(formatDueDate('')).toBe('—');
  });

  it('humanizes fee / collection status enums', () => {
    expect(humanizeFeeStatus('IN_PROGRESS')).toBe('In progress');
    expect(humanizeFeeStatus('INFO_REQUESTED')).toBe('Info requested');
    expect(humanizeFeeStatus('PENDING')).toBe('Pending');
    expect(humanizeFeeStatus('OPEN')).toBe('Open');
    expect(humanizeFeeStatus(null)).toBe('—');
  });
});
