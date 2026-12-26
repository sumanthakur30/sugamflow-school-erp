import {
  DRAFT_FIELDS,
  DRAFT_TTL_MS,
  draftHasContent,
  draftKey,
  errorsForStep,
  expandAdmitHighlightErrors,
  firstStepWithErrors,
  parseDraft,
  pickDraftFields,
  quickCoversErrors,
  sectionVisible,
  serializeDraft,
  stepOfError,
} from './student-wizard.util';

describe('wizard sections', () => {
  it('shows every section in the classic full form', () => {
    for (const s of ['personal', 'custom', 'academic', 'family', 'address', 'additional', 'fees'] as const) {
      expect(sectionVisible('full', 1, s)).toBeTrue();
    }
  });

  it('splits the sections across three steps without losing any', () => {
    const all = ['personal', 'custom', 'academic', 'family', 'address', 'additional', 'fees'] as const;
    for (const s of all) {
      const steps = [1, 2, 3].filter((n) => sectionVisible('wizard', n, s));
      expect(steps.length).toBe(1);
    }
    expect(sectionVisible('wizard', 1, 'academic')).toBeTrue();
    expect(sectionVisible('wizard', 2, 'family')).toBeTrue();
    expect(sectionVisible('wizard', 3, 'fees')).toBeTrue();
  });

  it('hides the long sections in quick admit', () => {
    expect(sectionVisible('quick', 1, 'personal')).toBeFalse();
  });
});

describe('error routing', () => {
  it('maps each error to the step that owns the field', () => {
    expect(stepOfError('firstName')).toBe(1);
    expect(stepOfError('className')).toBe(1);
    expect(stepOfError('section')).toBe(1);
    expect(stepOfError('cf_house')).toBe(1);
    expect(stepOfError('fatherName')).toBe(2);
    expect(stepOfError('mobile')).toBe(2);
    expect(stepOfError('permanentPin')).toBe(2);
    expect(stepOfError('emergencyContactNumber')).toBe(3);
  });

  it('filters errors for one step and finds the first failing step', () => {
    const errors = { firstName: 'req', fatherName: 'req', emergencyContactNumber: 'bad', gender: '' };
    expect(errorsForStep(errors, 1)).toEqual({ firstName: 'req' });
    expect(errorsForStep(errors, 2)).toEqual({ fatherName: 'req' });
    expect(firstStepWithErrors(errors)).toBe(1);
    expect(firstStepWithErrors({ emergencyContactNumber: 'bad' })).toBe(3);
    expect(firstStepWithErrors({ gender: '' })).toBe(null);
  });

  it('tells quick admit when an error needs the full wizard', () => {
    expect(quickCoversErrors({ firstName: 'req', mobile: 'req', cf_house: 'req' })).toBeTrue();
    expect(quickCoversErrors({ sessionId: 'req' })).toBeFalse();
  });

  it('copies host mobile and parent-name errors onto the visible fields', () => {
    const expanded = expandAdmitHighlightErrors({
      mobile: 'Enter a mobile number for the student or a parent.',
      fatherName: 'Enter a father, mother, or guardian name.',
    });
    expect(expanded['fatherMobile']).toBe('Enter a mobile number for the student or a parent.');
    expect(expanded['motherName']).toBe('Enter a father, mother, or guardian name.');
    expect(expanded['guardianName']).toBe('Enter a father, mother, or guardian name.');
  });
});

describe('browser draft', () => {
  const now = 1_700_000_000_000;

  it('never keeps Aadhaar or health details', () => {
    for (const key of ['aadhaar', 'fatherAadhaar', 'motherAadhaar', 'medicalInfo', 'allergies']) {
      expect(DRAFT_FIELDS.includes(key)).toBeFalse();
    }
    const picked = pickDraftFields({ firstName: 'Asha', aadhaar: '123412341234', medicalInfo: 'asthma', gender: 'Female' });
    expect(picked).toEqual({ firstName: 'Asha', gender: 'Female' });
  });

  it('does not count defaults as typed content', () => {
    expect(draftHasContent({ admissionDate: '2026-04-01', nationality: 'Indian', sameAddress: true }, {})).toBeFalse();
    expect(draftHasContent({ firstName: 'Asha' }, {})).toBeTrue();
    expect(draftHasContent({}, { house: 'Red' })).toBeTrue();
  });

  it('round trips a draft', () => {
    const raw = serializeDraft({ savedAt: now, mode: 'wizard', step: 2, fields: { firstName: 'Asha' }, custom: { house: 'Red' } });
    const parsed = parseDraft(raw, now + 1000);
    expect(parsed?.step).toBe(2);
    expect(parsed?.fields).toEqual({ firstName: 'Asha' });
    expect(parsed?.custom).toEqual({ house: 'Red' });
  });

  it('drops expired, future-dated and broken drafts', () => {
    const raw = serializeDraft({ savedAt: now, mode: 'wizard', step: 1, fields: { firstName: 'A' }, custom: {} });
    expect(parseDraft(raw, now + DRAFT_TTL_MS + 1)).toBe(null);
    expect(parseDraft(raw, now - 10 * 60_000)).toBe(null);
    expect(parseDraft('not json', now)).toBe(null);
    expect(parseDraft(null, now)).toBe(null);
    expect(parseDraft('{"savedAt":1}', now)).toBe(null);
  });

  it('ignores stored fields that are not on the draft list', () => {
    const raw = JSON.stringify({ savedAt: now, mode: 'bogus', step: 9, fields: { firstName: 'A', aadhaar: '1' }, custom: [] });
    const parsed = parseDraft(raw, now);
    expect(parsed?.fields).toEqual({ firstName: 'A' });
    expect(parsed?.mode).toBe('wizard');
    expect(parsed?.step).toBe(3);
    expect(parsed?.custom).toEqual({});
  });

  it('scopes the key by school and campus', () => {
    expect(draftKey('hcp', 'main')).toBe('sf.student-draft.hcp.main');
  });
});
