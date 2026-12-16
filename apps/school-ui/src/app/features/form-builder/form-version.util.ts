export type FormLayoutMode = 'SINGLE' | 'TABS' | 'WIZARD_STEPS';
export type FormVersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface FormVersionSummary {
  formKey: string;
  version: number;
  status: FormVersionStatus | string;
  layoutMode?: FormLayoutMode | string;
  branchId?: string | null;
  academicSessionId?: string | null;
  live?: boolean;
  changeNote?: string | null;
  createdBy?: string | null;
  createdAt?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
  payload?: Record<string, unknown>;
}

export const LAYOUT_MODES: { mode: FormLayoutMode; label: string; hint: string }[] = [
  { mode: 'SINGLE', label: 'Single page', hint: 'All sections on one scroll' },
  { mode: 'TABS', label: 'Tabs', hint: 'One tab per section' },
  { mode: 'WIZARD_STEPS', label: 'Wizard steps', hint: 'One step per section' },
];

export type PaymentGateway = 'SIMULATED' | 'RAZORPAY' | 'EASEBUZZ';

export const PAYMENT_GATEWAYS: { value: PaymentGateway; label: string }[] = [
  { value: 'SIMULATED', label: 'SIMULATED' },
  { value: 'RAZORPAY', label: 'RAZORPAY' },
  { value: 'EASEBUZZ', label: 'EASEBUZZ' },
];

export interface FormPublicConfig {
  enabled: boolean;
  slug: string;
  leadSync: boolean;
  createApplication: boolean;
  paymentEnabled: boolean;
  paymentGateway: PaymentGateway;
  paymentAmount: number;
  paymentLabel: string;
}

/** Defaults for public link / payment — always present so the editor never reads `.enabled` on undefined. */
export const DEFAULT_PUBLIC_CONFIG: FormPublicConfig = {
  enabled: false,
  slug: '',
  leadSync: true,
  createApplication: false,
  paymentEnabled: false,
  paymentGateway: 'SIMULATED',
  paymentAmount: 0,
  paymentLabel: 'Registration fee',
};

export function normalizeLayoutMode(raw: unknown): FormLayoutMode {
  const value = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/-/g, '_');
  if (value === 'TABS' || value === 'WIZARD_STEPS') return value;
  return 'SINGLE';
}

export function normalizePaymentGateway(raw: unknown): PaymentGateway {
  const value = String(raw ?? '')
    .trim()
    .toUpperCase();
  if (value === 'RAZORPAY' || value === 'EASEBUZZ') return value;
  return 'SIMULATED';
}

/** Merge API/live/draft publicConfig with safe defaults (null/undefined → defaults). */
export function normalizePublicConfig(raw: unknown): FormPublicConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const amount = Number(src['paymentAmount']);
  return {
    ...DEFAULT_PUBLIC_CONFIG,
    enabled: !!src['enabled'],
    slug: src['slug'] != null ? String(src['slug']) : '',
    leadSync: src['leadSync'] !== false && src['leadSync'] !== 'false',
    createApplication: !!src['createApplication'],
    paymentEnabled: !!src['paymentEnabled'],
    paymentGateway: normalizePaymentGateway(src['paymentGateway']),
    paymentAmount: Number.isFinite(amount) ? amount : 0,
    paymentLabel:
      src['paymentLabel'] != null && String(src['paymentLabel']).trim()
        ? String(src['paymentLabel'])
        : DEFAULT_PUBLIC_CONFIG.paymentLabel,
  };
}

export function isDraftVersion(row: FormVersionSummary | null | undefined): boolean {
  return String(row?.status ?? '').toUpperCase() === 'DRAFT';
}

export function canPublish(row: FormVersionSummary | null | undefined): boolean {
  return isDraftVersion(row);
}

export function canArchive(row: FormVersionSummary | null | undefined): boolean {
  if (!row) return false;
  const status = String(row.status ?? '').toUpperCase();
  if (status === 'ARCHIVED') return false;
  // Live published unscoped version must stay until another publish replaces it.
  if (status === 'PUBLISHED' && row.live) return false;
  return true;
}

export function versionLabel(row: FormVersionSummary): string {
  const parts = [`v${row.version}`, String(row.status ?? '').toUpperCase() || 'UNKNOWN'];
  if (row.live) parts.push('live');
  if (row.layoutMode) parts.push(normalizeLayoutMode(row.layoutMode));
  return parts.join(' · ');
}

/** Prefer newest draft, else newest published, else first row. */
export function pickOpenVersion(rows: FormVersionSummary[]): FormVersionSummary | null {
  if (!rows.length) return null;
  return (
    rows.find((r) => isDraftVersion(r)) ??
    rows.find((r) => String(r.status).toUpperCase() === 'PUBLISHED') ??
    rows[0]
  );
}

export function draftSaveBody(draft: {
  layoutMode?: unknown;
  changeNote?: unknown;
  branchId?: unknown;
  academicSessionId?: unknown;
  sections?: unknown;
  title?: unknown;
  formKey?: unknown;
  validationRules?: unknown;
  conditionalVisibility?: unknown;
  publicConfig?: unknown;
  listColumns?: unknown;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    formKey: draft.formKey,
    title: draft.title,
    sections: draft.sections ?? [],
    validationRules: draft.validationRules ?? [],
    conditionalVisibility: draft.conditionalVisibility ?? [],
    layoutMode: normalizeLayoutMode(draft.layoutMode),
    publicConfig: normalizePublicConfig(draft.publicConfig),
  };
  if (draft.listColumns !== undefined) {
    payload['listColumns'] = draft.listColumns ?? [];
  }
  return {
    layoutMode: normalizeLayoutMode(draft.layoutMode),
    changeNote: draft.changeNote ?? null,
    branchId: draft.branchId ?? null,
    academicSessionId: draft.academicSessionId ?? null,
    payload,
  };
}

/** Stable text form of a draft, for telling whether it has been edited since it was loaded or saved. */
export function draftSnapshot(draft: unknown): string {
  return draft ? JSON.stringify(draft) : '';
}

export function draftChanged(draft: unknown, snapshot: string): boolean {
  return !!draft && draftSnapshot(draft) !== snapshot;
}
