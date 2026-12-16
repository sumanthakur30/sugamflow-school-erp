import { blankCertificateTypeDraft, draftHasChanges } from './certificate-type-draft';

describe('certificate type draft', () => {
  it('a fresh form has no changes', () => {
    expect(draftHasChanges(blankCertificateTypeDraft())).toBe(false);
  });

  it('whitespace alone is not a change', () => {
    expect(draftHasChanges({ ...blankCertificateTypeDraft(), title: '   ' })).toBe(false);
  });

  it('typing a title, or picking another theme, is a change', () => {
    expect(draftHasChanges({ ...blankCertificateTypeDraft(), title: 'Bonafide' })).toBe(true);
    expect(draftHasChanges({ ...blankCertificateTypeDraft(), theme: 'formal' })).toBe(true);
    expect(draftHasChanges({ ...blankCertificateTypeDraft(), status: 'PUBLISHED' })).toBe(true);
  });
});
