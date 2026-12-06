import { TerminologyService, TERMINOLOGY_DEFAULTS } from './terminology.service';

describe('TerminologyService', () => {
  it('falls back to school defaults before load', () => {
    const api = { get: () => ({ pipe: () => ({ subscribe: () => undefined }) }) } as any;
    const service = new TerminologyService(api);
    expect(service.term('class')).toBe(TERMINOLOGY_DEFAULTS.class);
    expect(service.termPlural('class')).toBe('Classes');
    expect(service.classAppliedLabel('7', 'A')).toBe('Class 7-A');
  });

  it('applies loaded labels and plurals', () => {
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
    subscriber({
      labels: { class: 'Grade', section: 'Division' },
      plurals: { class: 'Grades' },
      defaults: TERMINOLOGY_DEFAULTS,
    });
    expect(service.term('class')).toBe('Grade');
    expect(service.term('section')).toBe('Division');
    expect(service.termPlural('class')).toBe('Grades');
    expect(service.classAppliedLabel('5', 'B')).toBe('Grade 5-B');
    expect(service.term('subject')).toBe('Subject');
  });
});
