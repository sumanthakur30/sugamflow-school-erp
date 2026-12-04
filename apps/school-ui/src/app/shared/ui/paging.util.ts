export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
export const DEFAULT_PAGE_SIZE = 25;

export interface PageWindow {
  page: number;
  size: number;
  total: number;
  totalPages: number;
  /** 1-based first row shown, 0 when empty. */
  from: number;
  /** 1-based last row shown. */
  to: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function clampPage(page: number, size: number, total: number): number {
  const pages = Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, size)));
  return Math.min(Math.max(0, Math.floor(page) || 0), pages - 1);
}

export function pageWindow(page: number, size: number, total: number): PageWindow {
  const safeSize = Math.max(1, Math.floor(size) || DEFAULT_PAGE_SIZE);
  const safeTotal = Math.max(0, Math.floor(total) || 0);
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeSize));
  const current = clampPage(page, safeSize, safeTotal);
  const from = safeTotal === 0 ? 0 : current * safeSize + 1;
  const to = Math.min(safeTotal, (current + 1) * safeSize);
  return {
    page: current,
    size: safeSize,
    total: safeTotal,
    totalPages,
    from,
    to,
    hasPrev: current > 0,
    hasNext: current < totalPages - 1,
  };
}

/** Rows for one page of an in-memory list. Out-of-range pages are clamped, never empty by accident. */
export function slicePage<T>(rows: readonly T[] | null | undefined, page: number, size: number): T[] {
  const list = rows ?? [];
  const w = pageWindow(page, size, list.length);
  return list.slice(w.from === 0 ? 0 : w.from - 1, w.to);
}

/** Page buttons to show: first, last, and a window around the current page, with gaps as null. */
export function pageButtons(page: number, totalPages: number, around = 1): (number | null)[] {
  const out: (number | null)[] = [];
  let last = -2;
  for (let p = 0; p < totalPages; p++) {
    if (p === 0 || p === totalPages - 1 || Math.abs(p - page) <= around) {
      if (p - last > 1) out.push(null);
      out.push(p);
      last = p;
    }
  }
  return out.filter((v, i) => !(v === null && i === 0));
}

/** Page state for a component that holds the full list in memory (bind with sf-table-pager). */
export class ClientPager {
  page = 0;
  size = DEFAULT_PAGE_SIZE;

  rows<T>(list: readonly T[] | null | undefined): T[] {
    return slicePage(list, this.page, this.size);
  }

  setSize(size: number): void {
    this.size = size;
    this.page = 0;
  }

  reset(): void {
    this.page = 0;
  }
}
