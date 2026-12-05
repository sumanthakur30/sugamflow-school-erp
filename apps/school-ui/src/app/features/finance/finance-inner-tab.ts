/** Inner Finance tabs selectable via workspace ?fin= (FF-4 deep-link). */
export type FinanceInnerTab =
  | 'overview'
  | 'collections'
  | 'heads'
  | 'structures'
  | 'concessions'
  | 'demand'
  | 'payments'
  | 'settings';

const FIN_TABS = new Set<string>([
  'overview',
  'collections',
  'heads',
  'structures',
  'concessions',
  'demand',
  'payments',
  'settings',
]);

/** Map workspace ?fin= query to an inner Finance tab; unknown values ignored. */
export function resolveFinanceInnerTab(raw: string | null | undefined): FinanceInnerTab | null {
  const key = String(raw || '')
    .trim()
    .toLowerCase();
  return FIN_TABS.has(key) ? (key as FinanceInnerTab) : null;
}
