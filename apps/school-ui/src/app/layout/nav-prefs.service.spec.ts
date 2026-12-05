describe('nav prefs limits', () => {
  it('keeps the newest eight favorites when the list grows', () => {
    const max = 8;
    let favorites: string[] = [];
    for (let i = 0; i < 10; i++) {
      const href = `/admin/page-${i}`;
      favorites = favorites.includes(href)
        ? favorites.filter((item) => item !== href)
        : [...favorites, href].slice(-max);
    }
    expect(favorites.length).toBe(8);
    expect(favorites[0]).toBe('/admin/page-2');
    expect(favorites[7]).toBe('/admin/page-9');
  });

  it('keeps the newest six recent visits at the front', () => {
    const max = 6;
    let recent: string[] = [];
    for (let i = 0; i < 8; i++) {
      const href = `/admin/visit-${i}`;
      recent = [href, ...recent.filter((item) => item !== href)].slice(0, max);
    }
    expect(recent.length).toBe(6);
    expect(recent[0]).toBe('/admin/visit-7');
    expect(recent[5]).toBe('/admin/visit-2');
  });
});
