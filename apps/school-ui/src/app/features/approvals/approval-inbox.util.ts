export interface ApprovalTaskFilterInput {
  id: string;
  workflowKey?: string;
  overdue?: boolean;
}

export function filterApprovalTasks<T extends ApprovalTaskFilterInput>(
  tasks: T[],
  workflowKey: string,
  overdueOnly: boolean,
): T[] {
  return tasks.filter((t) => {
    if (workflowKey && t.workflowKey !== workflowKey) {
      return false;
    }
    if (overdueOnly && !t.overdue) {
      return false;
    }
    return true;
  });
}
