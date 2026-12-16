export type WebsiteDoc = 'homepage' | 'seo' | 'theme' | 'page';

export const WEBSITE_DOC_LABELS: Record<WebsiteDoc, string> = {
  homepage: 'Homepage',
  seo: 'SEO',
  theme: 'Theme',
  page: 'Page editor',
};

export type WebsiteBaselines = Partial<Record<WebsiteDoc, string>>;

export function websiteSnapshot(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/** Documents edited since they were loaded or last saved. A document with no baseline yet has not loaded, so it is never "edited". */
export function dirtyWebsiteDocs(baselines: WebsiteBaselines, current: Record<WebsiteDoc, unknown>): WebsiteDoc[] {
  return (Object.keys(WEBSITE_DOC_LABELS) as WebsiteDoc[]).filter((doc) => {
    const baseline = baselines[doc];
    return baseline !== undefined && websiteSnapshot(current[doc]) !== baseline;
  });
}
