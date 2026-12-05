/** When Class marks may offer Publish (submitted sheets only — confirm UI required). */
export function canPublishSubmittedExam(status: string | null | undefined, examDefinitionId: string | null | undefined): boolean {
  return !!examDefinitionId && String(status || '').toUpperCase() === 'SUBMITTED';
}
