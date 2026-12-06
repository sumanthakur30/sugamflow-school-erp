import { TerminologyService, TERMINOLOGY_DEFAULTS } from './terminology.service';

function serviceWith(detail: unknown): TerminologyService {
  let subscriber: (v: unknown) => void = () => undefined;
  const api = {
    get: () => ({
      pipe: () => ({
        subscribe: (fn: (v: unknown) => void) => {
          subscriber = fn;
        },
      }),
    }),
  } as any;
  const service = new TerminologyService(api);
  service.load();
  subscriber(detail);
  return service;
}

/** Scenario D/E chrome expectations (API merge also covered in Java InstitutionProfile tests). */
describe('terminology scenarios D–E (TERM-6)', () => {
  it('Scenario D: class→Grade and section→Division update chrome; keys unchanged', () => {
    const service = serviceWith({
      labels: { class: 'Grade', section: 'Division' },
      plurals: { class: 'Grades' },
      defaults: TERMINOLOGY_DEFAULTS,
    });
    expect(service.term('class')).toBe('Grade');
    expect(service.term('section')).toBe('Division');
    expect(service.term('subject')).toBe('Subject');
    expect(service.classAppliedLabel('5', 'B')).toBe('Grade 5-B');
  });

  it('Scenario E: college-mode defaults expose Program/Semester/Course nouns', () => {
    const collegeDefaults = {
      ...TERMINOLOGY_DEFAULTS,
      class: 'Program',
      section: 'Semester',
      subject: 'Course',
      rollNo: 'PRN',
      staff: 'Faculty',
      exams: 'Results',
    };
    const service = serviceWith({
      labels: collegeDefaults,
      defaults: collegeDefaults,
    });
    expect(service.term('class')).toBe('Program');
    expect(service.term('section')).toBe('Semester');
    expect(service.term('subject')).toBe('Course');
    expect(service.classAppliedLabel('1', 'A')).toBe('Program 1-A');
  });
});
