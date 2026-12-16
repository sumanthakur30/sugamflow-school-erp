export interface CertificateTypeDraft {
  typeKey: string;
  title: string;
  category: string;
  status: string;
  templateKey: string;
  theme: string;
}

export function blankCertificateTypeDraft(): CertificateTypeDraft {
  return { typeKey: '', title: '', category: 'Academic', status: 'DRAFT', templateKey: '', theme: 'classic' };
}

/** True when the add form holds something the user typed or chose, so leaving would lose it. */
export function draftHasChanges(draft: CertificateTypeDraft): boolean {
  const blank = blankCertificateTypeDraft();
  return (Object.keys(blank) as (keyof CertificateTypeDraft)[]).some((k) => draft[k].trim() !== blank[k]);
}
