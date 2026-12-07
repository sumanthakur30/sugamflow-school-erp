import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog / route roles for Certificates (CAMPUS_ADMIN). */
const CERTIFICATE_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

export interface CertificatesWorkspaceGateContext {
  /** FEATURE_REPORT_BUILDER via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
}

function roleOk(role: string | null | undefined, allowed: Set<string>): boolean {
  const key = String(role || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return !!key && allowed.has(key);
}

function push(
  items: ModuleWorkspaceLink[],
  enabled: boolean,
  link: ModuleWorkspaceLink,
): void {
  if (enabled) items.push(link);
}

/**
 * Certificates Module Workspace slots (PRE-HR+ Crt / D3c / D6a / D7a / D8a).
 * Overview = existing Dashboard summary (`/api/student/documents/dashboard`).
 * List = All Certificates (sidebar primary).
 * Reports = Designer deep-link to report builder (D8a).
 * Settings = Certificate Types (existing catalog desk — D7a).
 * Empty Add omitted — bulk issue stays on the List page; no separate Add route.
 */
export function buildCertificatesWorkspaceSlots(
  ctx: CertificatesWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const reportBuilder = ctx.isEnabled('FEATURE_REPORT_BUILDER');
  const certAdmin = roleOk(ctx.role, CERTIFICATE_ADMIN_ROLES);
  const allowed = reportBuilder && certAdmin;

  const overview: ModuleWorkspaceLink[] = [];
  const list: ModuleWorkspaceLink[] = [];
  const reports: ModuleWorkspaceLink[] = [];
  const settings: ModuleWorkspaceLink[] = [];

  push(overview, allowed, {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/admin/certificates/dashboard',
  });

  // Canonical List = All Certificates (sidebar primary).
  push(list, allowed, {
    id: 'all-certificates',
    label: 'All Certificates',
    path: '/admin/certificates',
  });

  // Designer is the existing report-builder desk (D8a — no forked editor).
  push(reports, allowed, {
    id: 'designer',
    label: 'Designer',
    path: '/admin/reports',
    queryParams: { from: 'certificates' },
  });

  push(settings, allowed, {
    id: 'certificate-types',
    label: 'Certificate Types',
    path: '/admin/certificate-types',
  });

  return [
    { id: 'overview', items: overview },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: reports },
    { id: 'settings', items: settings },
  ];
}

export const CERTIFICATES_WORKSPACE_MODULE_PATH = '/admin/certificates';
export const CERTIFICATES_WORKSPACE_MODULE_LABEL = 'Certificates';
