import {
  ModuleWorkspaceLink,
  ModuleWorkspaceSlotDef,
} from '../../shared/module-workspace/module-workspace.types';

/** Mirrors nav-catalog Admit Cards roles. */
const ADMIT_CARD_ADMIN_ROLES = new Set([
  'SHOP_OWNER',
  'SUPER_ADMIN',
  'ADMIN',
  'PRINCIPAL',
]);

export interface ExaminationsWorkspaceGateContext {
  /** FEATURE_EXAM / FEATURE_REPORT_BUILDER via isEnabled. */
  isEnabled: (feature: string | undefined | null) => boolean;
  role: string | null | undefined;
  /** Institution preset — Exams/Tests/Results and Report cards/Transcripts labels. */
  preset?: string | null;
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

function examsListLabel(preset: string | null | undefined): string {
  const key = String(preset || '')
    .trim()
    .toLowerCase();
  if (key === 'coaching') return 'Tests';
  if (key === 'college') return 'Results';
  return 'Exams';
}

function reportCardsLabel(preset: string | null | undefined): string {
  const key = String(preset || '')
    .trim()
    .toLowerCase();
  return key === 'college' ? 'Transcripts' : 'Report cards';
}

/**
 * Examinations Module Workspace slots (PRE-EXAM / D3c / D6c / D8a).
 * Exams desk = List primary; Result approvals is a List sibling on the same desk.
 * Report cards + Admit Cards → Reports. Empty slots omitted by `sf-module-workspace`.
 */
export function buildExaminationsWorkspaceSlots(
  ctx: ExaminationsWorkspaceGateContext,
): ModuleWorkspaceSlotDef[] {
  const exam = ctx.isEnabled('FEATURE_EXAM');
  const reportBuilder = ctx.isEnabled('FEATURE_REPORT_BUILDER');
  const admitAdmin = roleOk(ctx.role, ADMIT_CARD_ADMIN_ROLES);

  const list: ModuleWorkspaceLink[] = [];
  const reports: ModuleWorkspaceLink[] = [];

  // Canonical List = Exams / Gradebook desk (sidebar primary).
  push(list, exam, {
    id: 'exams',
    label: examsListLabel(ctx.preset),
    path: '/admin/exam',
  });
  push(list, exam, {
    id: 'result-approvals',
    label: 'Result approvals',
    path: '/admin/exam',
    queryParams: { tab: 'student' },
  });

  // Report cards + Admit Cards are existing report desks (D8a).
  push(reports, exam, {
    id: 'report-cards',
    label: reportCardsLabel(ctx.preset),
    path: '/admin/exam/report-cards',
  });
  push(reports, reportBuilder && admitAdmin, {
    id: 'admit-cards',
    label: 'Admit Cards',
    path: '/admin/reports',
    queryParams: { template: 'admit_card' },
  });

  return [
    { id: 'overview', items: [] },
    { id: 'list', items: list },
    { id: 'add', items: [] },
    { id: 'reports', items: reports },
    { id: 'settings', items: [] },
  ];
}

export const EXAMINATIONS_WORKSPACE_MODULE_PATH = '/admin/exam';
export const EXAMINATIONS_WORKSPACE_MODULE_LABEL = 'Examinations';
