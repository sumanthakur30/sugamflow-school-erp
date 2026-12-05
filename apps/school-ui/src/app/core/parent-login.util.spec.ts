import {
  buildParentLinkUrl,
  failedParentLinks,
  findParentGenerateSecretKey,
  formatParentLinks,
  linkableParentUsernames,
  parentLinkActionLabel,
  parentLinkKindLabel,
  validateParentPassword,
} from './parent-login.util';

describe('parent login links', () => {
  it('builds an invite link without a kind', () => {
    expect(buildParentLinkUrl('https://school.example', 'INVITE', 'a b')).toBe(
      'https://school.example/onboarding/set-password?token=a%20b',
    );
  });

  it('marks reset links with kind=reset and trims the origin slash', () => {
    expect(buildParentLinkUrl('https://school.example/', 'RESET', 'tok')).toBe(
      'https://school.example/onboarding/set-password?token=tok&kind=reset',
    );
  });

  it('formats one tab separated line per parent and skips failures', () => {
    const items = [
      { username: 'parent-1', kind: 'INVITE' as const, token: 't1' },
      { username: 'parent-2', error: 'not a parent' },
      { username: 'parent-3', kind: 'RESET' as const, token: 't3' },
    ];
    expect(formatParentLinks(items, 'https://s.example')).toBe(
      'parent-1\thttps://s.example/onboarding/set-password?token=t1\n' +
        'parent-3\thttps://s.example/onboarding/set-password?token=t3&kind=reset',
    );
    expect(failedParentLinks(items).length).toBe(1);
  });

  it('lists only usernames that exist after generation', () => {
    expect(
      linkableParentUsernames([
        { username: 'a', status: 'CREATED' },
        { username: 'b', status: 'EXISTS' },
        { username: 'c', status: 'CONFLICT' },
        { username: 'd', status: 'WOULD_CREATE' },
      ]),
    ).toEqual(['a', 'b']);
    expect(linkableParentUsernames(null)).toEqual([]);
  });

  it('labels invite vs reset actions', () => {
    expect(parentLinkActionLabel(false)).toBe('Copy invite link');
    expect(parentLinkActionLabel(true)).toBe('Copy reset link');
    expect(parentLinkKindLabel('INVITE')).toBe('Invite link');
    expect(parentLinkKindLabel('RESET')).toBe('Password reset link');
  });
});

describe('parent generate D11 secrets', () => {
  it('accepts a normal generate payload without password fields', () => {
    expect(
      findParentGenerateSecretKey({
        dryRun: false,
        created: 1,
        accounts: [{ username: 'parent-1', status: 'CREATED', admissionNos: ['A-1'] }],
      }),
    ).toBe(null);
  });

  it('flags nested plaintext password keys', () => {
    expect(
      findParentGenerateSecretKey({
        accounts: [{ username: 'parent-1', tempPassword: 'Secret1!' }],
      }),
    ).toBe('accounts[0].tempPassword');
  });
});

describe('parent password policy', () => {
  it('accepts a strong password', () => {
    expect(validateParentPassword('Maple7river', 'parent-9310880575')).toBe(null);
  });

  it('rejects short, letter-only, digit-only and common passwords', () => {
    expect(validateParentPassword('ab1', 'p') === null).toBe(false);
    expect(validateParentPassword('onlyletters', 'p') === null).toBe(false);
    expect(validateParentPassword('1234567890', 'p') === null).toBe(false);
    expect(validateParentPassword('Password123', 'p') === null).toBe(false);
  });

  it('rejects a password that contains the mobile number in the username', () => {
    expect(validateParentPassword('xx9310880575yy1', 'parent-9310880575') === null).toBe(false);
  });
});