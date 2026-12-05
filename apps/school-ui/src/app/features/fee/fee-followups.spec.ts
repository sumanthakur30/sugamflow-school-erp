import {
  FOLLOW_UPS_OPEN_PATH,
  FOLLOW_UP_EMPTY_COPY,
  buildFollowUpActionBody,
  followUpActionPath,
  followUpActionStatusMessage,
  normalizeFollowUpRows,
} from './fee-followups';

describe('fee follow-ups (FF-5 / D5)', () => {
  it('lists OPEN tasks from the V12 follow-up API path', () => {
    expect(FOLLOW_UPS_OPEN_PATH).toBe('/api/fee/finance/follow-ups?status=OPEN');
  });

  it('normalizes OPEN queue rows for the Follow-ups table', () => {
    const rows = normalizeFollowUpRows([
      {
        id: '11111111-1111-1111-1111-111111111111',
        studentName: 'Asha',
        admissionNo: 'ADM-1',
        classSection: '8-A',
        amount: 5000,
        status: 'OPEN',
        dueAt: '2026-12-10T00:00:00Z',
      },
      { id: '', studentName: 'skip-blank' },
      null,
      { studentName: 'no-id' },
    ]);

    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe('11111111-1111-1111-1111-111111111111');
    expect(rows[0].studentName).toBe('Asha');
    expect(rows[0].status).toBe('OPEN');
    expect(normalizeFollowUpRows(undefined)).toEqual([]);
    expect(FOLLOW_UP_EMPTY_COPY.toLowerCase().includes('no open follow-up')).toBe(true);
  });

  it('builds Contact/Snooze/Close action bodies without auto-SMS/WA', () => {
    const contact = buildFollowUpActionBody('CONTACT');
    expect(contact).toEqual({ action: 'CONTACT', dryRun: true });

    const snooze = buildFollowUpActionBody('SNOOZE');
    expect(snooze).toEqual({ action: 'SNOOZE', days: 2 });

    const close = buildFollowUpActionBody('CLOSE');
    expect(close).toEqual({ action: 'CLOSE' });

    const withRecipientDry = buildFollowUpActionBody('CONTACT', {
      recipient: 'guardian@example.com',
      dryRun: true,
    });
    expect(withRecipientDry['dryRun']).toBe(true);
    expect(withRecipientDry['recipient']).toBe('guardian@example.com');

    const path = followUpActionPath('11111111-1111-1111-1111-111111111111');
    expect(path).toBe(
      '/api/fee/finance/follow-ups/11111111-1111-1111-1111-111111111111/actions',
    );
    expect(followUpActionStatusMessage('CONTACT')).toContain('no SMS');
  });
});
