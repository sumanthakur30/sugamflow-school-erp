import {
  isDueSoon,
  isOverdue,
  matchHomework,
  normalizedStatus,
  statusClass,
  statusLabel,
} from './lms.util';

describe('lms.util', () => {
  const published = {
    id: '1',
    title: 'Fractions',
    subjectKey: 'Math',
    sectionId: 's1',
    classSection: '5-A',
    status: 'PUBLISHED',
    dueAt: new Date(Date.now() + 2 * 86400000).toISOString(),
  };
  const overdue = {
    id: '2',
    title: 'Essay',
    subjectKey: 'English',
    sectionId: 's2',
    classSection: '6-B',
    status: 'PUBLISHED',
    dueAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  };
  const draft = {
    id: '3',
    title: 'Draft worksheet',
    subjectKey: 'Math',
    sectionId: 's1',
    status: 'DRAFT',
  };

  it('classifies due dates and status', () => {
    expect(normalizedStatus(draft)).toBe('DRAFT');
    expect(isOverdue(overdue)).toBe(true);
    expect(isDueSoon(published)).toBe(true);
    expect(statusLabel(overdue)).toBe('Overdue');
    expect(statusClass(draft)).toBe('draft');
  });

  it('filters homework register', () => {
    const rows = [published, overdue, draft];
    expect(matchHomework(rows, { q: 'essay' }).length).toBe(1);
    expect(matchHomework(rows, { status: 'OVERDUE' }).map((r) => r.id)).toEqual(['2']);
    expect(matchHomework(rows, { status: 'DRAFT' }).length).toBe(1);
    expect(matchHomework(rows, { sectionId: 's1' }).length).toBe(2);
  });
});
