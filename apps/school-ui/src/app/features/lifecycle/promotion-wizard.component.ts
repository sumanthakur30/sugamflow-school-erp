import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { canManageStudents } from '../../core/student-access.util';
import { DialogService } from '../../shared/ui/dialog.service';
import { SfWizardComponent, type SfWizardStep } from '../../shared/ui';
import { StudentLookupComponent } from '../../shared/student-lookup/student-lookup.component';
import { StudentLookupRow } from '../../shared/student-lookup/student-lookup.models';
import {
  SCOPE_CARDS,
  WIZARD_STEPS,
  buildMappingRows,
  canUseByClassEndpoint,
  decideAction,
  groupByTargetClass,
  mappingComplete,
  parseCustomIds,
  resolveScopeStudentIds,
  sessionDisplayName,
  toWizardStudent,
  type MappingRow,
  type PromotionScope,
  type WizardStudent,
} from './promotion-wizard.util';

@Component({
  selector: 'sf-promotion-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule, SfWizardComponent, StudentLookupComponent],
  templateUrl: './promotion-wizard.component.html',
  styleUrls: ['./promotion-wizard.component.scss'],
})
export class PromotionWizardComponent implements OnChanges {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly dialog = inject(DialogService);

  /** SPM-9 / D12 — promote / rollover confirm. */
  get canManageStudents(): boolean {
    return canManageStudents(this.auth.getRole(), this.auth.getPermissions());
  }

  @Input() sessions: unknown[] = [];
  @Input() promotionMaps: unknown[] = [];
  @Input() students: unknown[] = [];
  @Input() classOptions: string[] = [];
  /** Academic classes: { id, name }. */
  @Input() academicClasses: { id: string; name: string }[] = [];
  /** Sections with classId + studentLabel. */
  @Input() academicSections: { classId?: string; studentLabel?: string; name?: string }[] = [];
  @Input() classFieldKey = 'classApplied';
  @Input() promotionMapKey = 'default_grade_map';
  @Input() fromSession = '';
  @Input() initialStudentId = '';

  @Output() readonly completed = new EventEmitter<{ status: string }>();
  @Output() readonly failed = new EventEmitter<string>();

  readonly scopeCards = SCOPE_CARDS;
  readonly steps: SfWizardStep[] = WIZARD_STEPS.map((s) => ({ id: s.id, label: s.label }));

  stepIndex = 0;
  busy = false;
  error = '';
  status = '';

  scope: PromotionScope = 'one_class';
  toSession = '';
  alsoPromote = true;

  sectionLabel = '';
  className = '';
  multiClassLabels: string[] = [];
  customIdsRaw = '';
  singleStudentId = '';
  singleSummary: StudentLookupRow | null = null;

  /** IDs included after Select step (may be a subset of scope). */
  selectedIds: string[] = [];
  /** Mapping overrides keyed by from-class. */
  mappingOverrides: Record<string, string> = {};

  resultSummary = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['fromSession'] || changes['sessions']) {
      if (!this.toSession) {
        this.toSession = this.defaultToSession();
      }
    }
    if (changes['initialStudentId'] && this.initialStudentId) {
      this.scope = 'single';
      this.singleStudentId = this.initialStudentId;
      const match = this.wizardStudents.find((s) => s.id === this.initialStudentId);
      if (match) {
        this.singleSummary = {
          id: match.id,
          fullName: match.fullName,
          admissionNo: match.admissionNo,
          classSection: match.classSection,
          status: match.status,
        };
      }
    }
    if (changes['classOptions'] && !this.sectionLabel && this.classOptions.length) {
      this.sectionLabel = this.classOptions[0];
    }
    if (changes['academicClasses'] && !this.className && this.academicClasses.length) {
      this.className = this.academicClasses[0].name;
    }
  }

  get wizardStudents(): WizardStudent[] {
    return (this.students ?? []).map((s) => toWizardStudent(s, this.classFieldKey));
  }

  get classLabelsForClass(): Record<string, string[]> {
    const byId = new Map(this.academicClasses.map((c) => [c.id, c.name]));
    const out: Record<string, string[]> = {};
    for (const sec of this.academicSections ?? []) {
      const className = sec.classId ? byId.get(sec.classId) : undefined;
      const label = String(sec.studentLabel || sec.name || '').trim();
      if (!className || !label) continue;
      (out[className] ??= []).push(label);
    }
    return out;
  }

  get parentClassNames(): string[] {
    if (this.academicClasses.length) {
      return this.academicClasses.map((c) => c.name).filter(Boolean);
    }
    // Derive from section labels when academic classes API is empty.
    const roots = new Set<string>();
    for (const label of this.classOptions) {
      const m = label.match(/^(.*?)(?:[\s-]+[A-Z0-9]+)$/i);
      roots.add(m?.[1]?.trim() || label);
    }
    return [...roots].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  get mappings(): Record<string, string> {
    const map = (this.promotionMaps ?? []).find((m) => {
      const p = (m as { payload?: { definitionKey?: string }; definitionKey?: string })?.payload;
      const key = p?.definitionKey ?? (m as { definitionKey?: string })?.definitionKey;
      return key === this.promotionMapKey;
    }) as { payload?: { mappings?: Record<string, string> }; mappings?: Record<string, string> } | undefined;
    return map?.payload?.mappings ?? map?.mappings ?? {};
  }

  get scopeCandidateIds(): string[] {
    return resolveScopeStudentIds({
      scope: this.scope,
      students: this.wizardStudents,
      sectionLabel: this.sectionLabel,
      className: this.className,
      classLabelsForClass: this.classLabelsForClass,
      multiClassLabels: this.multiClassLabels,
      customIds: parseCustomIds(this.customIdsRaw),
      singleStudentId: this.singleStudentId,
    });
  }

  get selectedStudents(): WizardStudent[] {
    const set = new Set(this.selectedIds);
    return this.wizardStudents.filter((s) => set.has(s.id));
  }

  get scopeCandidateStudents(): WizardStudent[] {
    const set = new Set(this.scopeCandidateIds);
    return this.wizardStudents.filter((s) => set.has(s.id));
  }

  get mappingRows(): MappingRow[] {
    return buildMappingRows(
      this.wizardStudents,
      this.selectedIds,
      this.mappings,
      this.mappingOverrides,
    );
  }

  get action(): 'promote' | 'rollover' {
    return decideAction(this.fromSession, this.toSession);
  }

  get scopeLabel(): string {
    return this.scopeCards.find((c) => c.id === this.scope)?.title ?? this.scope;
  }

  get canAdvance(): boolean {
    switch (this.stepIndex) {
      case 0:
        return !!this.scope && (this.action === 'promote' || !!this.toSession.trim());
      case 1:
        return this.selectedIds.length > 0;
      case 2:
        return mappingComplete(this.mappingRows);
      case 3:
        return this.selectedIds.length > 0 && mappingComplete(this.mappingRows);
      case 4:
        return !this.busy && this.canManageStudents;
      default:
        return false;
    }
  }

  sessionKey(def: unknown): string {
    const row = def as { payload?: { definitionKey?: string }; definitionKey?: string } | null;
    return String(row?.payload?.definitionKey ?? row?.definitionKey ?? '').trim();
  }

  sessionName(def: unknown): string {
    return sessionDisplayName(def) || this.sessionKey(def);
  }

  defaultToSession(): string {
    const next = (this.sessions ?? []).find((s) => {
      const key = this.sessionKey(s);
      return key && key !== this.fromSession;
    });
    if (next) return this.sessionKey(next);
    return this.fromSession;
  }

  selectScope(id: PromotionScope): void {
    this.scope = id;
    this.selectedIds = [];
    this.mappingOverrides = {};
    this.resultSummary = '';
  }

  toggleMultiClass(label: string, checked: boolean): void {
    if (checked) {
      if (!this.multiClassLabels.includes(label)) {
        this.multiClassLabels = [...this.multiClassLabels, label];
      }
    } else {
      this.multiClassLabels = this.multiClassLabels.filter((c) => c !== label);
    }
  }

  isMultiSelected(label: string): boolean {
    return this.multiClassLabels.includes(label);
  }

  selectSingle(row: StudentLookupRow): void {
    this.singleStudentId = row.id;
    this.singleSummary = row;
  }

  clearSingle(): void {
    this.singleStudentId = '';
    this.singleSummary = null;
  }

  syncSelectionFromScope(): void {
    this.selectedIds = [...this.scopeCandidateIds];
  }

  toggleStudent(id: string, checked: boolean): void {
    if (checked) {
      if (!this.selectedIds.includes(id)) this.selectedIds = [...this.selectedIds, id];
    } else {
      this.selectedIds = this.selectedIds.filter((x) => x !== id);
    }
  }

  isSelected(id: string): boolean {
    return this.selectedIds.includes(id);
  }

  selectAllCandidates(): void {
    this.selectedIds = [...this.scopeCandidateIds];
  }

  clearSelection(): void {
    this.selectedIds = [];
  }

  setMappingTo(from: string, to: string): void {
    const mapped = this.mappings[from] ?? '';
    if (!to || to === mapped) {
      const next = { ...this.mappingOverrides };
      delete next[from];
      this.mappingOverrides = next;
    } else {
      this.mappingOverrides = { ...this.mappingOverrides, [from]: to };
    }
  }

  back(): void {
    if (this.stepIndex > 0) this.stepIndex -= 1;
    this.error = '';
  }

  next(): void {
    this.error = '';
    if (this.stepIndex === 0) {
      this.syncSelectionFromScope();
      if (!this.selectedIds.length) {
        this.error = 'No students match this scope. Adjust sessions / scope, then continue.';
        return;
      }
    }
    if (this.stepIndex === 1 && !this.selectedIds.length) {
      this.error = 'Select at least one student';
      return;
    }
    if (this.stepIndex === 2 && !mappingComplete(this.mappingRows)) {
      this.error = 'Every source class needs a target class';
      return;
    }
    if (this.stepIndex >= this.steps.length - 1) {
      void this.confirmAndRun();
      return;
    }
    this.stepIndex += 1;
  }

  private byClassLabel(): string | undefined {
    if (this.mappingRows.length === 1) return this.mappingRows[0].from;
    if (this.scope === 'one_section') return this.sectionLabel || undefined;
    return undefined;
  }

  private async confirmAndRun(): Promise<void> {
    if (!this.canManageStudents) {
      this.error = 'Promoting or moving students requires MANAGE_STUDENTS or an admin role.';
      return;
    }
    const count = this.selectedIds.length;
    const actionLabel =
      this.action === 'rollover'
        ? `move ${count} student(s) to ${this.toSession}` +
          (this.alsoPromote ? ' and promote them' : '')
        : `promote ${count} student(s)`;
    if (
      !(await this.dialog.confirm(`Confirm: ${actionLabel}? This cannot be undone from the wizard.`, {
        title: 'Confirm promotion',
        confirmLabel: this.action === 'rollover' ? 'Move & promote' : 'Promote',
      }))
    ) {
      return;
    }
    await this.execute();
  }

  private async execute(): Promise<void> {
    this.busy = true;
    this.error = '';
    this.status = '';
    this.resultSummary = '';
    try {
      const rows = this.mappingRows;
      const useByClass = canUseByClassEndpoint(this.scope, rows, this.byClassLabel());
      let summary = '';

      if (this.action === 'rollover') {
        if (useByClass && this.byClassLabel()) {
          const res = await this.postJson('/api/student/lifecycle/rollover-by-class', {
            classValue: this.byClassLabel(),
            targetSessionId: this.toSession,
            alsoPromote: this.alsoPromote,
            promotionMapKey: this.promotionMapKey,
          });
          summary = `Moved ${res['count'] ?? 0} student(s) from ${res['classValue']} into ${res['targetSessionId']}`;
        } else if (this.alsoPromote && rows.every((r) => !r.override)) {
          const res = await this.postJson('/api/student/lifecycle/rollover', {
            studentIds: this.selectedIds,
            targetSessionId: this.toSession,
            alsoPromote: true,
            promotionMapKey: this.promotionMapKey,
          });
          summary = `Moved ${res['count'] ?? 0} student(s) into ${this.toSession} (with promotion)`;
        } else {
          await this.postJson('/api/student/lifecycle/rollover', {
            studentIds: this.selectedIds,
            targetSessionId: this.toSession,
            alsoPromote: false,
            promotionMapKey: this.promotionMapKey,
          });
          if (this.alsoPromote) {
            const promoted = await this.promoteInBatches();
            summary = `Moved to ${this.toSession} and promoted ${promoted} student(s)`;
          } else {
            summary = `Moved ${this.selectedIds.length} student(s) into ${this.toSession}`;
          }
        }
      } else if (useByClass && this.byClassLabel()) {
        const res = await this.postJson('/api/student/lifecycle/promote-by-class', {
          classValue: this.byClassLabel(),
          promotionMapKey: this.promotionMapKey,
        });
        summary = `Promoted ${res['count'] ?? 0} student(s) from ${res['classValue']}`;
      } else {
        const promoted = await this.promoteInBatches();
        summary = `Promoted ${promoted} student(s)`;
      }

      this.busy = false;
      this.status = summary;
      this.resultSummary = summary;
      this.completed.emit({ status: summary });
    } catch (err: unknown) {
      this.busy = false;
      const msg =
        (err as { error?: { message?: string }; message?: string })?.error?.message ||
        (err as { message?: string })?.message ||
        'Promotion failed';
      this.error = msg;
      this.failed.emit(msg);
    }
  }

  private async promoteInBatches(): Promise<number> {
    const groups = groupByTargetClass(
      this.wizardStudents,
      this.selectedIds,
      this.mappings,
      this.mappingOverrides,
    );
    if (!groups.length) {
      throw new Error('No promotion mapping for the selected students');
    }
    let total = 0;
    for (const g of groups) {
      const body: Record<string, unknown> = {
        studentIds: g.studentIds,
        promotionMapKey: this.promotionMapKey,
      };
      const mapped = this.mappings[g.fromClass];
      if (g.toClass && g.toClass !== mapped) {
        body['targetClass'] = g.toClass;
      }
      const res = await this.postJson('/api/student/lifecycle/promote', body);
      total += Number(res['count'] ?? g.studentIds.length);
    }
    return total;
  }

  private postJson(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      this.api.post<Record<string, unknown>>(path, body).subscribe({
        next: (res) => resolve(res ?? {}),
        error: (err) => reject(err),
      });
    });
  }

  resetWizard(): void {
    this.stepIndex = 0;
    this.selectedIds = [];
    this.mappingOverrides = {};
    this.resultSummary = '';
    this.error = '';
    this.status = '';
    this.toSession = this.defaultToSession();
  }
}
