import { Observable, catchError, map, of } from 'rxjs';
import { ApiService } from '../../core/api.service';

export interface IdCardPreviewLine {
  key: string;
  label: string;
  value: string;
}

export interface IdCardPreviewResult {
  lines: IdCardPreviewLine[];
  name: string;
  usedFallback: boolean;
  source: 'server' | 'client';
  maxLines: number;
}

export interface IdCardFieldOverride {
  key: string;
  label?: string;
  type?: string;
  showOnIdCard?: boolean;
  idCardOrder?: number | null;
}

export interface IdCardPreviewRequest {
  /** IC-CFG-4 — STAFF absorbs employee_master only; default STUDENT. */
  subjectType?: 'STUDENT' | 'STAFF';
  /** IC-CFG-6 — draft override for idCardIncludeParentForm (student only). */
  includeParentForm?: boolean;
  studentId?: string | null;
  student?: Record<string, unknown>;
  staff?: Record<string, unknown>;
  answers?: Record<string, unknown>;
  fieldOverrides?: IdCardFieldOverride[];
}

/** IC-CFG-3 — POST /api/student/id-card/preview-lines (same composer as issue). */
export function fetchIdCardPreviewLines(
  api: ApiService,
  body: IdCardPreviewRequest,
): Observable<IdCardPreviewResult | null> {
  return api.post<IdCardPreviewResult>('/api/student/id-card/preview-lines', body ?? {}).pipe(
    map((raw) => normalizePreview(raw)),
    catchError(() => of(null)),
  );
}

function normalizePreview(raw: IdCardPreviewResult | null | undefined): IdCardPreviewResult | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const lines = Array.isArray(raw.lines)
    ? raw.lines.map((line) => ({
        key: String(line?.key ?? ''),
        label: String(line?.label ?? line?.key ?? ''),
        value: String(line?.value ?? '—'),
      }))
    : [];
  return {
    lines,
    name: String(raw.name || 'Student'),
    usedFallback: !!raw.usedFallback,
    source: 'server',
    maxLines: Number(raw.maxLines) || 8,
  };
}
