import { dirtyWebsiteDocs, websiteSnapshot } from './website-dirty';

describe('website dirty documents', () => {
  const current = () => ({ homepage: [{ type: 'HERO' }], seo: { defaultTitle: 'A' }, theme: { primaryColor: '#111' }, page: { slug: '' } });

  it('is empty when every document equals its baseline', () => {
    const c = current();
    const baselines = { homepage: websiteSnapshot(c.homepage), seo: websiteSnapshot(c.seo), theme: websiteSnapshot(c.theme), page: websiteSnapshot(c.page) };
    expect(dirtyWebsiteDocs(baselines, c)).toEqual([]);
  });

  it('lists only the documents that changed', () => {
    const c = current();
    const baselines = { homepage: websiteSnapshot(c.homepage), seo: websiteSnapshot(c.seo), theme: websiteSnapshot(c.theme), page: websiteSnapshot(c.page) };
    c.theme.primaryColor = '#222';
    c.page.slug = 'about';
    expect(dirtyWebsiteDocs(baselines, c)).toEqual(['theme', 'page']);
  });

  it('ignores a document whose baseline has not loaded yet', () => {
    const c = current();
    expect(dirtyWebsiteDocs({}, c)).toEqual([]);
  });
});
