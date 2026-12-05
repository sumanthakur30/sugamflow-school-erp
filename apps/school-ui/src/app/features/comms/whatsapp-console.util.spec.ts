import {
  campaignDraftValid,
  channelsLabel,
  filterAutomations,
  filterCampaigns,
  filterLogs,
  filterTemplates,
  formatWhen,
  statusClass,
  withWhatsAppChannel,
} from './whatsapp-console.util';

describe('whatsapp-console.util', () => {
  it('classifies delivery status pills', () => {
    expect(statusClass('SENT')).toBe('pill ok');
    expect(statusClass('FAILED')).toBe('pill danger');
    expect(statusClass('QUEUED')).toBe('pill info');
  });

  it('filters templates by event and search', () => {
    const rows = [
      { id: 'a', name: 'Fee WA', event: 'FEES', body: 'pay now' },
      { id: 'b', name: 'Absent', event: 'ATTENDANCE', body: 'missing' },
    ];
    expect(filterTemplates(rows, 'fee', '').map((r) => r.id)).toEqual(['a']);
    expect(filterTemplates(rows, '', 'ATTENDANCE').map((r) => r.id)).toEqual(['b']);
  });

  it('filters automations to WhatsApp-on only', () => {
    const rows = [
      { event: 'FEES', whatsappEnabled: true },
      { event: 'LIBRARY', whatsappEnabled: false },
    ];
    expect(filterAutomations(rows, true, '').map((r) => r.event)).toEqual(['FEES']);
  });

  it('filters campaigns and logs by status', () => {
    expect(
      filterCampaigns(
        [
          { title: 'A', status: 'SENT' },
          { title: 'B', status: 'FAILED' },
        ],
        'FAILED',
        '',
      ).map((r) => r.title),
    ).toEqual(['B']);
    expect(
      filterLogs(
        [
          { recipient: '98****01', status: 'SENT' },
          { recipient: '98****02', status: 'FAILED', lastError: '63007' },
        ],
        'FAILED',
        '63007',
      ).length,
    ).toBe(1);
  });

  it('validates campaign draft and WhatsApp channel toggle', () => {
    expect(campaignDraftValid('Hi', 'Body')).toBeTrue();
    expect(campaignDraftValid(' ', 'Body')).toBeFalse();
    expect(withWhatsAppChannel(['EMAIL', 'IN_APP'], true).sort()).toEqual(
      ['EMAIL', 'IN_APP', 'WHATSAPP'].sort(),
    );
    expect(withWhatsAppChannel(['WHATSAPP', 'IN_APP'], false)).toEqual(['IN_APP']);
  });

  it('formats labels and timestamps safely', () => {
    expect(channelsLabel(['WHATSAPP', 'IN_APP'])).toBe('WHATSAPP, IN_APP');
    expect(channelsLabel([])).toBe('—');
    expect(formatWhen(null)).toBe('—');
    expect(formatWhen('not-a-date')).toBe('not-a-date');
  });
});
