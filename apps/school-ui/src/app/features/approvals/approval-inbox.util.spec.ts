import { filterApprovalTasks } from './approval-inbox.util';

describe('filterApprovalTasks', () => {
  it('filters by workflow key and overdue flag', () => {
    const rows = [
      { id: '1', workflowKey: 'fee_concession', overdue: true },
      { id: '2', workflowKey: 'admission', overdue: false },
      { id: '3', workflowKey: 'fee_concession', overdue: false },
    ];
    expect(filterApprovalTasks(rows, 'fee_concession', true).map((t) => t.id)).toEqual(['1']);
    expect(filterApprovalTasks(rows, '', false).map((t) => t.id)).toEqual(['1', '2', '3']);
  });
});
