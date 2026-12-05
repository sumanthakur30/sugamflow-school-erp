export type ParentLinkKind = 'INVITE' | 'RESET';

export interface ParentLoginLink {
  username: string;
  kind: ParentLinkKind;
  token: string;
  expiresAt: string;
  accountCreated: boolean;
}

export interface ParentLoginBulkItem {
  username: string;
  kind?: ParentLinkKind | null;
  token?: string | null;
  expiresAt?: string | null;
  accountCreated?: boolean;
  error?: string | null;
}

/** Keys that must never appear on parent-accounts/generate (D11 — invite/reset only). */
export const PARENT_GENERATE_SECRET_KEYS = [
  'password',
  'tempPassword',
  'temporaryPassword',
  'plainPassword',
  'plaintextPassword',
  'generatedPassword',
] as const;

/** Link a parent opens to choose a password. INVITE is the default, RESET adds kind=reset. */
export function buildParentLinkUrl(origin: string, kind: ParentLinkKind | string, token: string): string {
  const base = `${origin.replace(/\/+$/, '')}/onboarding/set-password`;
  const query = `token=${encodeURIComponent(token)}`;
  return String(kind).toUpperCase() === 'RESET' ? `${base}?${query}&kind=reset` : `${base}?${query}`;
}

/** One "username<TAB>link" line per parent, suitable for pasting into a sheet or message tool. */
export function formatParentLinks(items: ParentLoginBulkItem[], origin: string): string {
  return items
    .filter((item) => !!item.token)
    .map((item) => `${item.username}\t${buildParentLinkUrl(origin, item.kind ?? 'INVITE', item.token as string)}`)
    .join('\n');
}

export function failedParentLinks(items: ParentLoginBulkItem[]): ParentLoginBulkItem[] {
  return items.filter((item) => !item.token);
}

/** Button label: invite for directory-only parents, reset when they already signed in. */
export function parentLinkActionLabel(installed: boolean | null | undefined): string {
  return installed ? 'Copy reset link' : 'Copy invite link';
}

/** Human label for a link kind returned by /parent-logins/link. */
export function parentLinkKindLabel(kind: ParentLinkKind | string | null | undefined): string {
  return String(kind ?? 'INVITE').toUpperCase() === 'RESET' ? 'Password reset link' : 'Invite link';
}

/**
 * D11 guard: generate responses must not carry plaintext passwords.
 * Returns the first forbidden key path found, or null when clean.
 */
export function findParentGenerateSecretKey(payload: unknown, path = ''): string | null {
  if (payload == null || typeof payload !== 'object') {
    return null;
  }
  if (Array.isArray(payload)) {
    for (let i = 0; i < payload.length; i++) {
      const hit = findParentGenerateSecretKey(payload[i], `${path}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    const next = path ? `${path}.${key}` : key;
    if (PARENT_GENERATE_SECRET_KEYS.some((secret) => secret.toLowerCase() === key.toLowerCase())) {
      return next;
    }
    const hit = findParentGenerateSecretKey(value, next);
    if (hit) return hit;
  }
  return null;
}

/** Mirrors the auth-service parent password policy so the admin gets feedback before the request. */
export function validateParentPassword(password: string, username: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password.length > 72) {
    return 'Password must be at most 72 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one digit.';
  }
  const lower = password.toLowerCase();
  if (['password1', 'password123', '12345678', '123456789', 'qwerty123', 'iloveyou1'].includes(lower)) {
    return 'Password is too common.';
  }
  const login = loginPart(username);
  if (login.length >= 4 && lower.includes(login)) {
    return 'Password must not contain the username.';
  }
  const identifier = login.includes('-') ? login.slice(login.lastIndexOf('-') + 1) : '';
  if (identifier.length >= 6 && lower.includes(identifier)) {
    return 'Password must not contain the username.';
  }
  return null;
}

function loginPart(username: string): string {
  let value = (username ?? '').trim().toLowerCase();
  const suffix = value.lastIndexOf('_');
  if (suffix > 0) {
    value = value.slice(0, suffix);
  }
  return value;
}

/** Usernames of generated accounts that exist and can receive a link. */
export function linkableParentUsernames(accounts: { username: string; status: string }[] | null | undefined): string[] {
  return (accounts ?? [])
    .filter((account) => account.status === 'CREATED' || account.status === 'EXISTS')
    .map((account) => account.username);
}