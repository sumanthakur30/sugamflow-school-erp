import { ClientPager, clampPage, pageButtons, pageWindow, slicePage } from './paging.util';

describe('pageWindow', () => {
  it('describes the first page', () => {
    const w = pageWindow(0, 25, 60);
    expect(w.totalPages).toBe(3);
    expect(w.from).toBe(1);
    expect(w.to).toBe(25);
    expect(w.hasPrev).toBeFalse();
    expect(w.hasNext).toBeTrue();
  });

  it('describes a short last page', () => {
    const w = pageWindow(2, 25, 60);
    expect(w.from).toBe(51);
    expect(w.to).toBe(60);
    expect(w.hasNext).toBeFalse();
  });

  it('handles an empty list and bad input', () => {
    const w = pageWindow(5, 0, -3);
    expect(w.total).toBe(0);
    expect(w.from).toBe(0);
    expect(w.to).toBe(0);
    expect(w.totalPages).toBe(1);
    expect(w.page).toBe(0);
  });
});

describe('slicePage', () => {
  const rows = Array.from({ length: 12 }, (_, i) => i + 1);

  it('returns one page of rows', () => {
    expect(slicePage(rows, 0, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(slicePage(rows, 2, 5)).toEqual([11, 12]);
  });

  it('clamps a page that no longer exists after the list shrinks', () => {
    expect(slicePage(rows, 9, 5)).toEqual([11, 12]);
    expect(clampPage(9, 5, 12)).toBe(2);
  });

  it('tolerates a missing list', () => {
    expect(slicePage(null, 0, 10)).toEqual([]);
    expect(slicePage(undefined, 3, 10)).toEqual([]);
  });
});

describe('pageButtons', () => {
  it('lists every page when there are few', () => {
    expect(pageButtons(0, 3)).toEqual([0, 1, 2]);
  });

  it('collapses the middle of a long list', () => {
    expect(pageButtons(0, 10)).toEqual([0, 1, null, 9]);
    expect(pageButtons(5, 10)).toEqual([0, null, 4, 5, 6, null, 9]);
    expect(pageButtons(9, 10)).toEqual([0, null, 8, 9]);
  });
});

describe('ClientPager', () => {
  it('pages an in-memory list and resets on size change', () => {
    const pager = new ClientPager();
    const list = Array.from({ length: 60 }, (_, i) => i);
    expect(pager.rows(list).length).toBe(25);
    pager.page = 2;
    expect(pager.rows(list).length).toBe(10);
    pager.setSize(10);
    expect(pager.page).toBe(0);
    expect(pager.rows(list).length).toBe(10);
  });

  it('clamps a stale page after the list shrinks', () => {
    const pager = new ClientPager();
    pager.page = 5;
    expect(pager.rows([1, 2, 3])).toEqual([1, 2, 3]);
  });
});
