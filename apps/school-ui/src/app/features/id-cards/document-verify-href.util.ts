/** Prefer same-origin verify path from token so Verify never follows a stale localhost meta URL. */
export function documentVerifyHref(doc: {
  verificationToken?: string | null;
  verifyUrl?: string | null;
}): string {
  const token = String(doc?.verificationToken ?? '').trim();
  if (token) {
    return `/verify/document/${encodeURIComponent(token)}`;
  }
  return String(doc?.verifyUrl ?? '').trim();
}
