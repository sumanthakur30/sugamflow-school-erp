import { mergeWorkspaceQueryParams } from './workspace-redirect';

describe('workspaceRedirect helpers (PRE-SHELL / D5a)', () => {
  it('merges inbound query params with fixed workspace params (fixed wins)', () => {
    expect(
      mergeWorkspaceQueryParams({ admissionNo: 'A1', tab: 'stale' }, { tab: 'dues' }),
    ).toEqual({ admissionNo: 'A1', tab: 'dues' });
  });

  it('handles empty inbound query and array values', () => {
    expect(mergeWorkspaceQueryParams(null, { slot: 'list' })).toEqual({ slot: 'list' });
    expect(mergeWorkspaceQueryParams({ id: ['x', 'y'] }, { slot: 'add' })).toEqual({
      id: 'x',
      slot: 'add',
    });
  });
});
