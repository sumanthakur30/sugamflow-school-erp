import { documentVerifyHref } from './document-verify-href.util';

describe('documentVerifyHref', () => {
  it('prefers same-origin path from verificationToken over stale verifyUrl', () => {
    expect(
      documentVerifyHref({
        verificationToken: 'abc123',
        verifyUrl: 'http://localhost:4300/verify/document/abc123',
      }),
    ).toBe('/verify/document/abc123');
  });

  it('falls back to verifyUrl when token missing', () => {
    expect(
      documentVerifyHref({
        verifyUrl: 'https://school.sugamflow.com/verify/document/xyz',
      }),
    ).toBe('https://school.sugamflow.com/verify/document/xyz');
  });
});
