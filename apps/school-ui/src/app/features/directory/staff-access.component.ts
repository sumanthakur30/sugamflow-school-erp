import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AccountInviteService, RoleTemplate } from '../../core/account-invite.service';
import { environment } from '../../environments/environment';
import { SettingsContextBarComponent, SettingsSaveBarComponent } from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { DialogService } from '../../shared/ui/dialog.service';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { SaveResult, listDifferenceCount, screenScopeHint, summariseSaveResults } from '../settings-centre/settings-screen';
import { HrWorkspaceComponent } from './hr-workspace.component';
import { Observable, concat, of } from 'rxjs';
import { catchError, map, toArray } from 'rxjs/operators';

type StaffAccount = {
  id: number;
  name: string;
  username?: string;
  email?: string;
  role?: string;
  status?: string;
  shopId?: string;
};

type StaffPermissions = {
  userId: number;
  username: string;
  name: string;
  role: string;
  permissions: string[];
};

/** School-relevant subset of platform PermissionCatalog.ALL */
const SCHOOL_PERMISSION_OPTIONS: { code: string; label: string; hint: string }[] = [
  { code: 'MANAGE_STAFF', label: 'Manage staff', hint: 'Invite/edit staff and access controls' },
  { code: 'MANAGE_CUSTOMERS', label: 'People records', hint: 'Students, guardians, directory edits' },
  { code: 'MANAGE_ORDERS', label: 'Operational actions', hint: 'Workflow actions and day-to-day processing' },
  { code: 'MANAGE_FINANCE', label: 'Finance', hint: 'Fee, payroll, and finance screens' },
  { code: 'MANAGE_GST', label: 'GST / tax', hint: 'Tax reporting where enabled' },
  { code: 'PROCUREMENT_VIEW', label: 'Procurement view', hint: 'View purchase / expense data' },
  { code: 'PROCUREMENT_FINANCE', label: 'Procurement finance', hint: 'Approve finance for purchases' },
  {
    code: 'MANAGE_ACADEMIC_STRUCTURE',
    label: 'Class & Section Management',
    hint: 'Create/edit classes, sections, subjects, and teaching assignments (not admission ops)',
  },
  {
    code: 'MANAGE_ADMISSIONS',
    label: 'Manage admissions',
    hint: 'Applications / leads writes — does not grant Class & Section Management',
  },
];

@Component({
  selector: 'sf-staff-access',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    HrWorkspaceComponent,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
  ],
  templateUrl: './staff-access.component.html',
  styleUrls: ['./staff-access.component.scss', '../../shared/admin-page.scss'],
})
export class StaffAccessComponent implements OnInit, HasUnsavedChanges {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Staff access' },
  ];
  private readonly invites = inject(AccountInviteService);
  private readonly accountsBase = `${environment.apiBaseUrl}/api/v1/accounts`;

  /** Shell Module › Slot crumbs come from sf-hr-workspace (PRE-HR). */
  readonly permissionOptions = SCHOOL_PERMISSION_OPTIONS;

  loading = true;
  saving = false;
  error = '';
  status = '';
  q = '';

  roleTemplates: RoleTemplate[] = [];
  accounts: StaffAccount[] = [];
  selectedId: number | null = null;
  selected: StaffPermissions | null = null;
  draftPermissions: string[] = [];

  teacherDefaults: string[] = [];
  teacherDefaultsEnabled = true;
  saveError = '';
  private storedTeacherDefaults: string[] = [];
  private storedTeacherEnabled = true;

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
    this.loadTeacherDefaults();
  }

  /** Switches flipped in the teacher defaults, plus permissions added or removed for the open account. */
  get unsavedCount(): number {
    const teacher =
      (this.teacherDefaultsEnabled !== this.storedTeacherEnabled ? 1 : 0) +
      listDifferenceCount(this.storedTeacherDefaults, this.teacherDefaults);
    const account = this.selected ? listDifferenceCount(this.selected.permissions || [], this.draftPermissions) : 0;
    return teacher + account;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('staff-access', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  private async confirmDiscard(what: string): Promise<boolean> {
    if (!this.hasUnsavedChanges()) {
      return true;
    }
    return this.dialog.confirm(`You have unsaved changes. ${what}`, {
      title: 'Unsaved changes',
      confirmLabel: 'Discard',
      cancelLabel: 'Keep editing',
      tone: 'danger',
    });
  }

  async refresh(): Promise<void> {
    if (await this.confirmDiscard('Reloading discards them.')) {
      this.reload();
      this.loadTeacherDefaults();
    }
  }

  async chooseAccount(id: number): Promise<void> {
    if (id === this.selectedId) {
      return;
    }
    if (await this.confirmDiscard('Opening another login discards them.')) {
      this.selectAccount(id);
    }
  }

  discard(): void {
    this.teacherDefaultsEnabled = this.storedTeacherEnabled;
    this.teacherDefaults = [...this.storedTeacherDefaults];
    this.resetDraft();
    this.saveError = '';
    this.status = '';
  }

  private staffModuleDoc: Record<string, unknown> = {};

  loadTeacherDefaults(): void {
    this.http.get<any>(`${environment.apiBaseUrl}/api/config/modules/staff`).subscribe({
      next: (res) => {
        const doc = res?.data ?? res ?? {};
        this.staffModuleDoc = doc;
        const data = doc.settings ?? doc;
        this.teacherDefaultsEnabled = data.applyTeacherDefaultsOnInvite !== false;
        const list = data.defaultTeacherPermissions;
        this.teacherDefaults = Array.isArray(list) && list.length
          ? list.map((p: string) => String(p).toUpperCase())
          : ['MANAGE_CUSTOMERS', 'MANAGE_ORDERS'];
        this.rememberTeacherDefaults();
      },
      error: () => {
        this.teacherDefaults = ['MANAGE_CUSTOMERS', 'MANAGE_ORDERS'];
        this.rememberTeacherDefaults();
      },
    });
  }

  private rememberTeacherDefaults(): void {
    this.storedTeacherEnabled = this.teacherDefaultsEnabled;
    this.storedTeacherDefaults = [...this.teacherDefaults];
  }

  toggleTeacherDefault(code: string): void {
    const upper = code.toUpperCase();
    if (this.teacherDefaults.some((p) => p === upper)) {
      this.teacherDefaults = this.teacherDefaults.filter((p) => p !== upper);
    } else {
      this.teacherDefaults = [...this.teacherDefaults, upper];
    }
  }

  isTeacherDefaultOn(code: string): boolean {
    return this.teacherDefaults.some((p) => p === code.toUpperCase());
  }

  private saveTeacherDefaults(): Observable<SaveResult> {
    const prev =
      this.staffModuleDoc['settings'] && typeof this.staffModuleDoc['settings'] === 'object'
        ? { ...(this.staffModuleDoc['settings'] as Record<string, unknown>) }
        : {};
    const settings = {
      ...prev,
      applyTeacherDefaultsOnInvite: this.teacherDefaultsEnabled,
      defaultTeacherPermissions: this.teacherDefaults,
      teacherCanMarkAttendance: true,
      teacherCanEnterMarks: true,
      directoryEnabled: prev['directoryEnabled'] !== false,
    };
    return this.http
      .put(`${environment.apiBaseUrl}/api/config/modules/staff`, {
        ...this.staffModuleDoc,
        moduleKey: 'staff',
        settings,
      })
      .pipe(
        map((res): SaveResult => {
          this.staffModuleDoc = (res as any)?.data ?? res ?? this.staffModuleDoc;
          this.rememberTeacherDefaults();
          return { ok: true, message: 'Default teacher permissions saved. New TEACHER invites can use Apply defaults.' };
        }),
        catchError((err) =>
          of<SaveResult>({ ok: false, message: err?.error?.message || 'Could not save teacher defaults.' }),
        ),
      );
  }

  applyDefaultsToSelected(): void {
    if (!this.selected || !this.teacherDefaults.length) {
      return;
    }
    this.draftPermissions = [...this.teacherDefaults];
  }

  get filteredAccounts(): StaffAccount[] {
    const needle = this.q.trim().toLowerCase();
    if (!needle) {
      return this.accounts;
    }
    return this.accounts.filter((a) => {
      const blob = `${a.name} ${a.username || ''} ${a.email || ''} ${a.role || ''} ${a.status || ''}`.toLowerCase();
      return blob.includes(needle);
    });
  }

  get dirty(): boolean {
    if (!this.selected) {
      return false;
    }
    const a = [...(this.selected.permissions || [])].map((p) => p.toUpperCase()).sort().join('|');
    const b = [...this.draftPermissions].map((p) => p.toUpperCase()).sort().join('|');
    return a !== b;
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    this.status = '';
    let pending = 2;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.loading = false;
        if (this.selectedId != null) {
          this.selectAccount(this.selectedId);
        }
      }
    };

    this.invites.listSchoolRoleTemplates().subscribe({
      next: (rows) => {
        this.roleTemplates = (rows || []).filter((r) => r.code !== 'OWNER');
        done();
      },
      error: () => {
        this.roleTemplates = this.invites.localSchoolTemplates().filter((r) => r.code !== 'OWNER');
        done();
      },
    });

    this.http.get<StaffAccount[]>(this.accountsBase).subscribe({
      next: (rows) => {
        this.accounts = rows || [];
        done();
      },
      error: (err) => {
        this.error = err?.error?.message || err?.message || 'Could not load staff accounts. Is account-service running?';
        this.accounts = [];
        done();
      },
    });
  }

  selectAccount(id: number): void {
    this.selectedId = id;
    this.error = '';
    this.status = '';
    this.http.get<StaffPermissions>(`${this.accountsBase}/${id}/permissions`).subscribe({
      next: (perms) => {
        this.selected = perms;
        this.draftPermissions = [...(perms.permissions || [])];
      },
      error: (err) => {
        this.selected = null;
        this.draftPermissions = [];
        this.error = err?.error?.message || err?.message || 'Could not load permissions for this account.';
      },
    });
  }

  isOn(code: string): boolean {
    return this.draftPermissions.some((p) => p.toUpperCase() === code.toUpperCase());
  }

  toggle(code: string): void {
    if (this.saving) {
      return;
    }
    const upper = code.toUpperCase();
    if (this.isOn(upper)) {
      this.draftPermissions = this.draftPermissions.filter((p) => p.toUpperCase() !== upper);
    } else {
      this.draftPermissions = [...this.draftPermissions, upper];
    }
  }

  /** Saves each part that has edits (teacher defaults first, then the open login), with the same requests as before. */
  save(): void {
    if (this.saving || !this.hasUnsavedChanges()) {
      return;
    }
    const teacherChanged =
      this.teacherDefaultsEnabled !== this.storedTeacherEnabled ||
      listDifferenceCount(this.storedTeacherDefaults, this.teacherDefaults) > 0;
    this.saving = true;
    this.saveError = '';
    this.status = '';
    const steps: Observable<SaveResult>[] = [];
    if (teacherChanged) {
      steps.push(this.saveTeacherDefaults());
    }
    if (this.selected && this.dirty) {
      steps.push(this.savePermissions());
    }
    concat(...steps)
      .pipe(toArray())
      .subscribe((results) => {
        this.saving = false;
        const summary = summariseSaveResults(results);
        this.saveError = summary.error;
        this.status = summary.error ? '' : summary.message;
      });
  }

  private savePermissions(): Observable<SaveResult> {
    const target = this.selected!;
    return this.http
      .put<StaffPermissions>(`${this.accountsBase}/${target.userId}/permissions`, {
        permissions: this.draftPermissions,
      })
      .pipe(
        map((perms): SaveResult => {
          this.selected = perms;
          this.draftPermissions = [...(perms.permissions || [])];
          // Best-effort sync into auth JWT store
          this.http.post(`${this.accountsBase}/${perms.userId}/permissions/sync-auth`, {}).subscribe({
            next: () => undefined,
            error: () => undefined,
          });
          return {
            ok: true,
            message:
              `Saved permissions for ${perms.name || perms.username}. ` +
              `They must sign out and sign in again for menu limits to apply.`,
          };
        }),
        catchError((err) =>
          of<SaveResult>({ ok: false, message: err?.error?.message || err?.message || 'Save failed.' }),
        ),
      );
  }

  resetDraft(): void {
    if (this.selected) {
      this.draftPermissions = [...(this.selected.permissions || [])];
    }
  }
}
