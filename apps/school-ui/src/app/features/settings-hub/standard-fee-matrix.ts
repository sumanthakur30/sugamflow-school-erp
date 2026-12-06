/**
 * Standard fees matrix ↔ finance_definition TYPE_FEE_STRUCTURE façade (D2 / FF-4).
 * Demand and collection already resolve amounts via FeeStructureMatcher; this grid
 * reads the same structures and saves through PUT /api/fee/finance/standard-fees.
 */
import { FeeStructureRow, matchFeeStructure } from './fee-structure-match';

export interface FeeCategory {
  headKey: string;
  label: string;
  frequency: string;
}

export interface SchoolClass {
  name: string;
  sequenceNo?: number;
}

export interface AmountCell {
  /**
   * Bound to `<input type="number">` — Angular may store a number or null after edit.
   * Always parse with {@link parseCellAmount}; never call `.trim()` directly.
   */
  amount: string | number | null;
  active: boolean;
}

/** Safe numeric parse for matrix cells (string | number | null from number inputs). */
export function parseCellAmount(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) {
    return 0;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const text = String(raw).trim();
  if (text === '') {
    return 0;
  }
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : NaN;
}

/** Keep cell.amount as a string so later Save/validate never see a bare number. */
export function normalizeCellAmount(cell: AmountCell): void {
  if (cell.amount === null || cell.amount === undefined) {
    cell.amount = '';
    return;
  }
  if (typeof cell.amount === 'number') {
    cell.amount = Number.isFinite(cell.amount) ? String(cell.amount) : '';
  }
}

export interface KnownHead {
  key: string;
  label: string;
  frequency: string;
}

export interface StructureLine {
  headKey?: string;
  amount?: number | string;
  frequency?: string;
  active?: boolean;
  status?: string;
}

export interface BoundStandardFeeMatrix {
  categories: FeeCategory[];
  cells: Map<string, AmountCell>;
  /** Matched finance structure definitionKey per class (empty when none). */
  structureKeyByClass: Map<string, string>;
  /** Prefer a class that already has structure amounts so the grid is not blank. */
  preferredClass: string;
}

export function cellKey(className: string, headKey: string): string {
  return `${className}::${headKey}`;
}

export function getOrCreateCell(cells: Map<string, AmountCell>, className: string, headKey: string): AmountCell {
  const key = cellKey(className, headKey);
  let cell = cells.get(key);
  if (!cell) {
    cell = { amount: '', active: false };
    cells.set(key, cell);
  }
  return cell;
}

/** Bind class×head cells from active finance structures for the academic session. */
export function bindStandardFeeMatrix(input: {
  classes: SchoolClass[];
  structures: FeeStructureRow[];
  sessionId: string;
  knownHeads: KnownHead[];
  standardFees: FeeCategory[];
}): BoundStandardFeeMatrix {
  const cells = new Map<string, AmountCell>();
  const structureKeyByClass = new Map<string, string>();
  const used = new Map<string, string>();
  const classesWithAmounts: string[] = [];

  for (const cls of input.classes) {
    const key = matchFeeStructure(input.structures, cls.name, input.sessionId);
    structureKeyByClass.set(cls.name, key);
    if (!key) continue;
    const structure = (input.structures || []).find((row) => row?.definitionKey === key);
    const lines = (structure as { payload?: { lines?: StructureLine[] } } | undefined)?.payload?.lines;
    if (!Array.isArray(lines)) continue;
    let classHasAmount = false;
    for (const line of lines) {
      const headKey = String(line?.headKey || '').trim().toUpperCase();
      if (!headKey) continue;
      if (!used.has(headKey) && line?.frequency) {
        used.set(headKey, String(line.frequency).trim().toUpperCase());
      } else if (!used.has(headKey)) {
        used.set(headKey, '');
      }
      const cell = getOrCreateCell(cells, cls.name, headKey);
      cell.amount = line?.amount === 0 || line?.amount ? String(line.amount) : '';
      cell.active = line?.active !== false && String(line?.status || '').toUpperCase() !== 'INACTIVE';
      if (cell.active && Number(cell.amount) > 0) classHasAmount = true;
    }
    if (classHasAmount) classesWithAmounts.push(cls.name);
  }

  // Prefer a class that already has priced structure lines (avoids Grade 1 ₹0 vs Grade 8 ₹21,200).
  const preferredClass = classesWithAmounts[0] || input.classes[0]?.name || '';

  const order = new Map(input.standardFees.map((fee, index) => [fee.headKey, index]));
  const categories = [...used.keys()]
    .sort((a, b) => (order.get(a) ?? 100) - (order.get(b) ?? 100) || a.localeCompare(b))
    .map((headKey) => {
      const standard = input.standardFees.find((fee) => fee.headKey === headKey);
      const known = input.knownHeads.find((head) => head.key === headKey);
      return {
        headKey,
        label: known?.label || standard?.label || headKey,
        frequency: used.get(headKey) || known?.frequency || standard?.frequency || 'Y',
      };
    });

  for (const cls of input.classes) {
    for (const fee of categories) {
      getOrCreateCell(cells, cls.name, fee.headKey);
    }
  }

  return { categories, cells, structureKeyByClass, preferredClass };
}

/**
 * For each class with no Use-ticked rows, tick Use on every positive amount.
 * Matches fee-service: a class with only inactive amounts used to be cleared silently.
 * Classes that already have at least one active fee keep intentional inactive lines.
 */
export function activatePricedCells(
  cells: Map<string, AmountCell>,
  classes: SchoolClass[],
  categories: FeeCategory[],
): number {
  let enabled = 0;
  for (const cls of classes) {
    let hasActive = false;
    const pricedInactive: AmountCell[] = [];
    for (const fee of categories) {
      const cell = cells.get(cellKey(cls.name, fee.headKey)) || { amount: '', active: false };
      const amount = parseCellAmount(cell.amount);
      if (cell.active && Number.isFinite(amount) && amount > 0) {
        hasActive = true;
      } else if (!cell.active && Number.isFinite(amount) && amount > 0) {
        pricedInactive.push(cell);
      }
    }
    if (hasActive || !pricedInactive.length) {
      continue;
    }
    for (const cell of pricedInactive) {
      cell.active = true;
      enabled++;
    }
  }
  return enabled;
}

export function buildStandardFeesSaveBody(input: {
  sessionId: string;
  categories: FeeCategory[];
  classes: SchoolClass[];
  cells: Map<string, AmountCell>;
}): {
  academicSessionId: string;
  categories: Array<{ headKey: string; label: string; frequency: string }>;
  classes: Array<{
    className: string;
    lines: Array<{ headKey: string; amount: number; active: boolean }>;
  }>;
} {
  return {
    academicSessionId: input.sessionId,
    categories: input.categories.map((fee) => ({
      headKey: fee.headKey,
      label: fee.label,
      frequency: fee.frequency,
    })),
    classes: input.classes.map((cls) => ({
      className: cls.name,
      lines: input.categories
        .map((fee) => {
          const cell = input.cells.get(cellKey(cls.name, fee.headKey)) || { amount: '', active: false };
          const amount = parseCellAmount(cell.amount);
          return {
            headKey: fee.headKey,
            amount: Number.isFinite(amount) ? amount : 0,
            active: cell.active,
          };
        })
        .filter((line) => line.active || line.amount > 0),
    })),
  };
}

/** True when at least one class has an active priced line (something to persist). */
export function standardFeesSaveHasPricedLines(body: ReturnType<typeof buildStandardFeesSaveBody>): boolean {
  return body.classes.some((cls) => cls.lines.some((line) => line.active && line.amount > 0));
}

/** Validate matrix before save; returns an error message or null. */
export function validateStandardFeeMatrix(input: {
  categories: FeeCategory[];
  classes: SchoolClass[];
  cells: Map<string, AmountCell>;
}): { error: string; className?: string } | null {
  if (!input.categories.length) {
    return { error: 'Add at least one fee type before saving.' };
  }
  for (const cls of input.classes) {
    for (const fee of input.categories) {
      const cell = input.cells.get(cellKey(cls.name, fee.headKey)) || { amount: '', active: false };
      const amount = parseCellAmount(cell.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return { error: `Amount for ${fee.label} in ${cls.name} must be a number.`, className: cls.name };
      }
      if (cell.active && amount <= 0) {
        return {
          error: `${fee.label} for ${cls.name} needs an amount, or turn it off.`,
          className: cls.name,
        };
      }
    }
  }
  return null;
}
