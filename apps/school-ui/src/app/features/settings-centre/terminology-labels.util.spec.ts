import {
  buildTerminologySaveBody,
  defaultPlural,
  humanizeTerminologyKey,
  rowsFromDetail,
} from './terminology-labels.util';

describe('terminology-labels.util', () => {
  it('humanizes camelCase keys', () => {
    expect(humanizeTerminologyKey('classTeacher')).toBe('Class Teacher');
    expect(humanizeTerminologyKey('rollNo')).toBe('Roll No.');
  });

  it('derives simple English plurals', () => {
    expect(defaultPlural('Class')).toBe('Classes');
    expect(defaultPlural('Grade')).toBe('Grades');
    expect(defaultPlural('Faculty')).toBe('Faculties');
    expect(defaultPlural('Exams')).toBe('Exams');
    expect(defaultPlural('Roll No.')).toBe('Roll No.');
  });

  it('builds rows from detail payload', () => {
    const rows = rowsFromDetail({
      keys: ['class', 'section'],
      defaults: { class: 'Class', section: 'Section' },
      labels: { class: 'Grade', section: 'Section' },
      plurals: { class: 'Grades', section: 'Sections' },
      pluralOverrides: { class: 'Grades' },
    });
    expect(rows[0]).toEqual({
      key: 'class',
      singular: 'Grade',
      plural: 'Grades',
      defaultSingular: 'Class',
    });
  });

  it('saves only sparse overrides', () => {
    const body = buildTerminologySaveBody([
      { key: 'class', singular: 'Grade', plural: 'Grades', defaultSingular: 'Class' },
      { key: 'section', singular: 'Section', plural: 'Sections', defaultSingular: 'Section' },
    ]);
    expect(body.overrides).toEqual({ class: 'Grade' });
    expect(body.plurals).toEqual({});
  });

  it('includes custom plural when it differs from derived', () => {
    const body = buildTerminologySaveBody([
      { key: 'class', singular: 'Class', plural: 'Forms', defaultSingular: 'Class' },
    ]);
    expect(body.overrides).toEqual({});
    expect(body.plurals).toEqual({ class: 'Forms' });
  });
});
