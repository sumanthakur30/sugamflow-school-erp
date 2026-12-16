/** Text shown after a save. Shared by both page layouts so the wording cannot drift. */
export function savedMessage(groupCount: number): string {
  return groupCount === 1 ? 'Saved. This applies to new activity straight away.' : `Saved ${groupCount} settings groups.`;
}

/** The server's own message when it sent one, else a generic prompt to check the values. */
export function saveErrorMessage(err: unknown): string {
  const message = (err as { error?: { message?: string } } | null)?.error?.message;
  return message ?? 'Not saved. Check the values and try again.';
}
