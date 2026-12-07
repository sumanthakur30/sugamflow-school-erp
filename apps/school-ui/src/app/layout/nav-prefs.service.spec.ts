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

describe('showRecentlyVisited org gate', () => {
  /** Mirrors NavPrefsService: only false disables; missing/error stay ON. */
  function resolveShow(value: unknown): boolean {
    return value !== false;
  }

  it('defaults ON when the setting is missing or non-false', () => {
    expect(resolveShow(undefined)).toBe(true);
    expect(resolveShow(null)).toBe(true);
    expect(resolveShow(true)).toBe(true);
    expect(resolveShow('yes')).toBe(true);
  });

  it('turns OFF only for explicit false', () => {
    expect(resolveShow(false)).toBe(false);
  });

  it('skips recording while the org toggle is OFF and keeps the stored list', () => {
    let showRecentlyVisited = false;
    let recent = ['/admin/students', '/admin/fees'];
    const recordVisit = (href: string) => {
      if (!showRecentlyVisited) return;
      recent = [href, ...recent.filter((item) => item !== href)].slice(0, 6);
    };
    recordVisit('/admin/library');
    expect(recent).toEqual(['/admin/students', '/admin/fees']);
    showRecentlyVisited = true;
    recordVisit('/admin/library');
    expect(recent[0]).toBe('/admin/library');
  });
});
