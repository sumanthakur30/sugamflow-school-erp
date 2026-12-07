import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { canManageStudents } from '../../core/student-access.util';
import { ParentLoginActionsComponent } from '../parent-login/parent-login-actions.component';
import { ParentLoginBulkComponent } from '../parent-login/parent-login-bulk.component';
import {
  SfCellTemplateDirective,
  SfColumn,
  SfCrumb,
  SfDataTableComponent,
  SfFilterBarComponent,
  SfKpiCardComponent,
  SfPageHeaderComponent,
} from '../../shared/ui';
import { StudentsWorkspaceComponent } from '../students/students-workspace.component';

export interface ParentChildRow {
  id: string;
  admissionNo?: string;
  fullName?: string;
  classSection?: string;
  status?: string;
}

export interface ParentDeskRow {
  id: string;
  username: string;
  displayName?: string;
  subjectRef?: string;
  installed?: boolean;
  mobile?: string | null;
  childrenCount: number;
  children: ParentChildRow[];
  mergeConflict?: boolean;
  conflictMobile?: string;
  conflictUsernames?: string[];
  createdAt?: string;
  lastSeenAt?: string;
}

@Component({
  selector: 'sf-parents',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ParentLoginActionsComponent,
    ParentLoginBulkComponent,
    StudentsWorkspaceComponent,
    SfPageHeaderComponent,
    SfKpiCardComponent,
    SfFilterBarComponent,
    SfDataTableComponent,
    SfCellTemplateDirective,
  ],
  templateUrl: './parents.component.html',
  styleUrls: ['../../shared/admin-page.scss', './parents.component.scss'],
})
export class ParentsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);

  /** SPM-9 / D12 — parent link / unlink / merge. */
  get canManageStudents(): boolean {
    return canManageStudents(this.auth.getRole(), this.auth.getPermissions());
  }

  /** Shell Module › Slot crumbs come from sf-students-workspace (PRE-STU). */
  readonly breadcrumbs: SfCrumb[] = [];

  readonly columns: SfColumn<ParentDeskRow>[] = [
    { key: 'parent', label: 'Parent' },
    { key: 'contact', label: 'Contact' },
    { key: 'childrenCount', label: 'Students', align: 'right' },
    { key: 'status', label: 'Access' },
    { key: 'actions', label: '' },
  ];

  rows: ParentDeskRow[] = [];
  conflicts: Array<{ type: string; mobile?: string; admissionNo?: string; usernames: string[] }> = [];
  query = '';
  loading = false;
  error = '';
  statusMsg = '';

  selected: ParentDeskRow | null = null;
  selectedIds = new Set<string>();
  linkAdmissionNos = '';
  unlinkAdmissionNo = '';
  mergeKeep = '';
  mergeDiscard = '';
  busy = false;

  ngOnInit(): void {
    this.load();
  }

  get totalParents(): number {
    return this.rows.length;
  }

  get linkedParents(): number {
    return this.rows.filter((r) => (r.childrenCount || 0) > 0).length;
  }

  get needsInviteCount(): number {
    return this.rows.filter((r) => !r.installed).length;
  }

  get conflictCount(): number {
    return this.conflicts.length;
  }

  get selectedCount(): number {
    return this.selectedIds.size;
  }

  get selectedUsernames(): string[] {
    return [...this.selectedIds];
  }

  load(): void {
    this.loading = true;
    this.error = '';
    const q = this.query.trim();
    const path = q ? `/api/student/parent-accounts?q=${encodeURIComponent(q)}` : '/api/student/parent-accounts';
    this.api.get<any>(path).subscribe({
      next: (res) => {
        this.loading = false;
        this.rows = res?.parents || [];
        this.conflicts = res?.conflicts || [];
        const valid = new Set(this.rows.map((r) => r.username));
        this.selectedIds = new Set([...this.selectedIds].filter((id) => valid.has(id)));
        if (this.selected) {
          this.selected = this.rows.find((r) => r.username === this.selected?.username) || null;
        }
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message ?? 'Could not load parents';
      },
    });
  }

  search(): void {
    this.load();
  }

  clearSearch(): void {
    this.query = '';
    this.load();
  }

  toggleRow(id: string, checked: boolean): void {
    const next = new Set(this.selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selectedIds = next;
  }

  toggleAll(checked: boolean): void {
    if (!checked) {
      this.selectedIds = new Set();
      return;
    }
    this.selectedIds = new Set(this.rows.map((r) => r.username));
  }

  clearSelection(): void {
    this.selectedIds = new Set();
  }

  openParent(row: ParentDeskRow): void {
    this.selected = row;
    this.linkAdmissionNos = '';
    this.unlinkAdmissionNo = '';
    this.mergeKeep = row.username;
    this.mergeDiscard =
      (row.conflictUsernames || []).find((u) => u !== row.username) || '';
    this.statusMsg = '';
    this.error = '';
  }

  closeDetail(): void {
    this.selected = null;
  }

  linkChildren(): void {
    if (!this.selected || this.busy) return;
    const admissionNos = this.linkAdmissionNos
      .split(/[\s,;]+/)
      .map((v) => v.trim())
      .filter(Boolean);
    if (!admissionNos.length) {
      this.error = 'Enter at least one admission number to link.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/student/parent-accounts/link', {
        username: this.selected.username,
        admissionNos,
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.statusMsg = `Linked ${res?.linked ?? 0} student(s) to ${this.selected?.username}`;
          this.linkAdmissionNos = '';
          this.load();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Link failed';
        },
      });
  }

  unlinkChild(admissionNo?: string): void {
    if (!this.selected || this.busy) return;
    const no = (admissionNo || this.unlinkAdmissionNo || '').trim();
    if (!no) {
      this.error = 'Choose a student to unlink.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/student/parent-accounts/unlink', {
        username: this.selected.username,
        admissionNos: [no],
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.statusMsg = `Unlinked ${res?.unlinked ?? 0} student(s) from ${this.selected?.username}`;
          this.unlinkAdmissionNo = '';
          this.load();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Unlink failed';
        },
      });
  }

  mergeAccounts(): void {
    if (this.busy) return;
    const keep = this.mergeKeep.trim();
    const discard = this.mergeDiscard.trim();
    if (!keep || !discard || keep === discard) {
      this.error = 'Pick two different parent usernames to merge.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api
      .post<any>('/api/student/parent-accounts/merge', {
        keepUsername: keep,
        discardUsername: discard,
      })
      .subscribe({
        next: (res) => {
          this.busy = false;
          this.statusMsg = `Merged into ${res?.keepUsername}; moved ${res?.movedChildren ?? 0} child link(s)`;
          this.selected = null;
          this.load();
        },
        error: (err) => {
          this.busy = false;
          this.error = err?.error?.message ?? 'Merge failed';
        },
      });
  }

  formatCreated(row: ParentDeskRow): string {
    if (!row.createdAt) return '—';
    const d = new Date(row.createdAt);
    return Number.isNaN(d.getTime()) ? row.createdAt : d.toLocaleString();
  }
}
