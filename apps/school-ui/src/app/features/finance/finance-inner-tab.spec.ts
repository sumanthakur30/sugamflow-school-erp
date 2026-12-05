import { resolveFinanceInnerTab } from './finance-inner-tab';

describe('resolveFinanceInnerTab', () => {
  it('opens Structures from ?fin=structures', () => {
    expect(resolveFinanceInnerTab('structures')).toBe('structures');
    expect(resolveFinanceInnerTab('Structures')).toBe('structures');
  });

  it('ignores blank or unknown values', () => {
    expect(resolveFinanceInnerTab(null)).toBe(null);
    expect(resolveFinanceInnerTab('')).toBe(null);
    expect(resolveFinanceInnerTab('nope')).toBe(null);
  });
});
