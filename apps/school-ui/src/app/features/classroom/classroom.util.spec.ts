import {
  draftValid,
  emptyHintFor,
  filterClassroomItems,
  itemDetail,
  statusClass,
  statusLabel,
} from './classroom.util';

describe('classroom.util', () => {
  it('returns kind-specific empty hints', () => {
    expect(emptyHintFor('QUESTION')).toContain('Paper builder');
    expect(emptyHintFor('OFFLINE_TEST')).toContain('CSV');
  });

  it('maps status chips', () => {
    expect(statusClass('DRAFT')).toBe('draft');
    expect(statusClass('CLOSED')).toBe('closed');
    expect(statusLabel('PUBLISHED')).toBe('Published');
  });

  it('validates drafts', () => {
    expect(draftValid('STUDY_MATERIAL', {
      title: '',
      note: '',
      subject: '',
      mediaType: 'NOTE',
      url: '',
      eventDate: '',
      sectionId: '',
      status: 'PUBLISHED',
    })).toBe(false);
    expect(draftValid('CALENDAR', {
      title: 'Sports day',
      note: '',
      subject: '',
      mediaType: 'NOTE',
      url: '',
      eventDate: '',
      sectionId: '',
      status: 'PUBLISHED',
    })).toBe(false);
    expect(draftValid('CALENDAR', {
      title: 'Sports day',
      note: '',
      subject: '',
      mediaType: 'NOTE',
      url: '',
      eventDate: '2026-12-10',
      sectionId: '',
      status: 'PUBLISHED',
    })).toBe(true);
  });

  it('filters by query and status', () => {
    const rows = [
      {
        id: '1',
        title: 'Fractions worksheet',
        status: 'PUBLISHED',
        payload: { subject: 'Math', classSection: '5-A' },
      },
      {
        id: '2',
        title: 'Draft quiz',
        status: 'DRAFT',
        payload: { subject: 'Science', classSection: '5-B' },
      },
    ];
    expect(filterClassroomItems(rows, { q: 'fraction' }).length).toBe(1);
    expect(filterClassroomItems(rows, { status: 'DRAFT' }).map((r) => r.id)).toEqual(['2']);
    expect(filterClassroomItems(rows, { sectionLabel: '5-A' }).length).toBe(1);
    expect(itemDetail(rows[0]).includes('Math')).toBe(true);
  });
});
