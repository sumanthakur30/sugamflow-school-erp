import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { SettingsContextBarComponent, SettingsSaveBarComponent } from '../../shared/settings';
import { SfFormFieldComponent, SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import { DialogService } from '../../shared/ui/dialog.service';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';
import {
  SCHOOL_MONTH_CHIPS,
  SchoolProfileForm,
  blankSchoolProfile,
  deriveSessionRange,
  formatSessionRangeLabel,
  normalizeSchoolMonths,
  orderedSchoolMonths,
} from './school-profile.model';

/** Follow from the session and the school months, so they are not counted as separate edits. */
const DERIVED_KEYS = new Set(['sessionStartMonth', 'sessionStartDate', 'sessionEndDate']);

type SessionRow = {
  definitionKey?: string;
  key?: string;
  name?: string;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
};

@Component({
  selector: 'sf-school-profile',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SfFormFieldComponent,
    SfSkeletonComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
  ],
  templateUrl: './school-profile.component.html',
  styleUrls: ['../../shared/admin-page.scss', './school-profile.component.scss'],
})
export class SchoolProfileComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);
  private readonly auth = inject(AuthSessionService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'School Profile' },
  ];
  readonly monthChips = SCHOOL_MONTH_CHIPS;

  form: SchoolProfileForm = blankSchoolProfile();
  sessions: SessionRow[] = [];
  loading = signal(true);
  saving = signal(false);
  saveMessage = signal('');
  saveError = signal('');
  private profileDoc: Record<string, unknown> = {};
  private feeDoc: Record<string, unknown> = {};

  get sessionRangeLabel(): string {
    return formatSessionRangeLabel(this.form.sessionStartDate, this.form.sessionEndDate);
  }

  sessionLabel(row: SessionRow): string {
    const payload = row.payload && typeof row.payload === 'object' ? row.payload : row;
    return String(payload['name'] || row.name || row.definitionKey || row.key || '');
  }

  sessionKeyOf(row: SessionRow): string {
    return String(row.definitionKey || row.key || row.payload?.['definitionKey'] || '');
  }

  /** What is stored, as last loaded or saved. The save bar counts differences from it. */
  private stored: SchoolProfileForm = blankSchoolProfile();

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
  }

  unsavedCount(): number {
    return changedFormKeys(this.stored, this.form).filter((k) => !DERIVED_KEYS.has(k)).length;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('school-profile', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.form = this.cloneForm(this.stored);
    this.saveError.set('');
    this.saveMessage.set('');
  }

  /** Header "Refresh": reload from the server, asking first when it would drop edits. */
  async refresh(): Promise<void> {
    if (this.hasUnsavedChanges()) {
      const ok = await this.dialog.confirm('Reloading drops the changes you have not saved. Reload anyway?', {
        title: 'Unsaved changes',
        confirmLabel: 'Reload',
        cancelLabel: 'Stay',
        tone: 'danger',
      });
      if (!ok) {
        return;
      }
    }
    this.reload();
  }

  private cloneForm(form: SchoolProfileForm): SchoolProfileForm {
    return { ...form, schoolMonths: [...form.schoolMonths] };
  }

  reload(): void {
    this.loading.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    forkJoin({
      profile: this.api
        .get<Record<string, unknown>>('/api/compliance/profile')
        .pipe(catchError(() => of({} as Record<string, unknown>))),
      sessions: this.api
        .get<SessionRow[]>('/api/student/lifecycle/sessions')
        .pipe(catchError(() => of([] as SessionRow[]))),
      fee: this.api
        .get<Record<string, unknown>>('/api/config/modules/fee')
        .pipe(catchError(() => of({} as Record<string, unknown>))),
    }).subscribe({
      next: ({ profile, sessions, fee }) => {
        this.profileDoc = profile ?? {};
        this.feeDoc = fee ?? {};
        this.sessions = Array.isArray(sessions) ? sessions : [];
        this.form = this.formFromSources(profile, this.sessions, fee);
        this.refreshDerivedRange();
        this.stored = this.cloneForm(this.form);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.saveError.set(err?.error?.message ?? 'Could not load school profile.');
      },
    });
  }

  monthOn(month: number): boolean {
    return this.form.schoolMonths.includes(month);
  }

  toggleMonth(month: number, on: boolean): void {
    const set = new Set(this.form.schoolMonths);
    if (on) {
      set.add(month);
    } else {
      set.delete(month);
    }
    this.form.schoolMonths = orderedSchoolMonths([...set]);
    if (!this.form.schoolMonths.length) {
      this.form.schoolMonths = orderedSchoolMonths([4]);
    }
    this.form.sessionStartMonth = this.form.schoolMonths[0];
    this.refreshDerivedRange();
  }

  onSessionChange(): void {
    this.refreshDerivedRange();
  }

  refreshDerivedRange(): void {
    const derived = deriveSessionRange(this.form.sessionKey, this.form.schoolMonths);
    if (!derived) {
      return;
    }
    this.form.sessionStartMonth = derived.sessionStartMonth;
    this.form.sessionStartDate = derived.startDate;
    this.form.sessionEndDate = derived.endDate;
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    if (!this.form.schoolName.trim()) {
      this.saveError.set('Full name is required.');
      return;
    }
    if (!this.form.sessionKey.trim()) {
      this.saveError.set('Pick a current session.');
      return;
    }
    if (this.form.shortSmsName.trim().length > 20) {
      this.saveError.set('Short name for SMS must be 20 characters or fewer.');
      return;
    }
    this.refreshDerivedRange();
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');

    const profileBody = {
      ...this.profileDoc,
      schoolName: this.form.schoolName.trim(),
      schoolTagline: this.form.schoolTagline.trim() || null,
      headerTagline: this.form.headerTagline.trim() || null,
      shortSmsName: this.form.shortSmsName.trim() || null,
      schoolCode: this.form.schoolCode.trim() || null,
      boardCode: this.form.boardCode || 'CBSE',
      affiliationNumber: this.form.affiliationNumber.trim() || null,
      udisePlus: this.form.udisePlus.trim() || null,
      principalName: this.form.principalName.trim() || null,
      principalMobile: this.form.principalMobile.trim() || null,
      whatsappNumber: this.form.whatsappNumber.trim() || null,
      schoolPhone: this.form.schoolPhone.trim() || null,
      schoolEmail: this.form.schoolEmail.trim() || null,
      websiteUrl: this.form.websiteUrl.trim() || null,
      schoolMonths: orderedSchoolMonths(this.form.schoolMonths),
      sessionStartMonth: this.form.sessionStartMonth,
      sessionStartDate: this.form.sessionStartDate || null,
      sessionEndDate: this.form.sessionEndDate || null,
      activePackKey:
        this.profileDoc['activePackKey'] ||
        `${this.form.boardCode || 'CBSE'}-2026.1`,
    };

    const feeSettings = {
      ...((this.feeDoc['settings'] as Record<string, unknown>) || {}),
      sessionStartMonth: this.form.sessionStartMonth,
    };
    const feeBody = {
      ...this.feeDoc,
      moduleKey: 'fee',
      settings: feeSettings,
    };

    const sessionPayload = this.sessionPayloadForSave();

    let sideSaveFailed = '';
    forkJoin({
      profile: this.api.put<Record<string, unknown>>('/api/compliance/profile', profileBody),
      fee: this.api.put<Record<string, unknown>>('/api/config/modules/fee', feeBody).pipe(
        catchError(() => {
          sideSaveFailed += ' the fee session start month';
          return of(this.feeDoc);
        }),
      ),
      session: this.api
        .put<Record<string, unknown>>(
          `/api/student/lifecycle/sessions/${encodeURIComponent(this.form.sessionKey)}`,
          sessionPayload,
        )
        .pipe(
          catchError(() => {
            sideSaveFailed += sideSaveFailed ? ' and the session dates' : ' the session dates';
            return of(sessionPayload);
          }),
        ),
    }).subscribe({
      next: ({ profile, fee }) => {
        this.profileDoc = profile ?? this.profileDoc;
        this.feeDoc = fee ?? this.feeDoc;
        this.form = this.formFromSources(this.profileDoc, this.sessions, this.feeDoc);
        this.saving.set(false);
        if (sideSaveFailed) {
          // Keep the old snapshot so Save stays enabled for the retry.
          this.saveError.set(
            `School profile saved, but${sideSaveFailed} could not be updated. Save again to retry.`,
          );
          return;
        }
        this.stored = this.cloneForm(this.form);
        this.saveMessage.set(
          'Saved. Fee session start month and lifecycle session dates are in sync. The session switcher stays authoritative for the active year.',
        );
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message ?? 'Not saved. Check the values and try again.');
      },
    });
  }

  private formFromSources(
    profile: Record<string, unknown>,
    sessions: SessionRow[],
    fee: Record<string, unknown>,
  ): SchoolProfileForm {
    const feeSettings =
      fee?.['settings'] && typeof fee['settings'] === 'object'
        ? (fee['settings'] as Record<string, unknown>)
        : {};
    const currentKey =
      this.pickCurrentSessionKey(sessions) || this.auth.getSessionId() || '';
    const sessionRow = sessions.find((s) => this.sessionKeyOf(s) === currentKey);
    const payload =
      sessionRow?.payload && typeof sessionRow.payload === 'object'
        ? sessionRow.payload
        : (sessionRow as Record<string, unknown>) || {};
    const months = normalizeSchoolMonths(profile['schoolMonths'] ?? payload['schoolMonths']);
    const startMonth = Number(
      profile['sessionStartMonth'] ?? feeSettings['sessionStartMonth'] ?? months[0] ?? 4,
    );
    const form = blankSchoolProfile();
    form.schoolName = String(profile['schoolName'] ?? '');
    form.schoolTagline = String(profile['schoolTagline'] ?? '');
    form.headerTagline = String(profile['headerTagline'] ?? '');
    form.shortSmsName = String(profile['shortSmsName'] ?? '');
    form.schoolCode = String(profile['schoolCode'] ?? '');
    form.boardCode = String(profile['boardCode'] ?? 'CBSE');
    form.affiliationNumber = String(profile['affiliationNumber'] ?? '');
    form.udisePlus = String(profile['udisePlus'] ?? '');
    form.principalName = String(profile['principalName'] ?? '');
    form.principalMobile = String(profile['principalMobile'] ?? '');
    form.whatsappNumber = String(profile['whatsappNumber'] ?? '');
    form.schoolPhone = String(profile['schoolPhone'] ?? '');
    form.schoolEmail = String(profile['schoolEmail'] ?? '');
    form.websiteUrl = String(profile['websiteUrl'] ?? '');
    form.sessionKey = currentKey;
    form.schoolMonths = orderedSchoolMonths(months);
    form.sessionStartMonth = startMonth >= 1 && startMonth <= 12 ? startMonth : 4;
    form.sessionStartDate = String(profile['sessionStartDate'] ?? payload['startDate'] ?? '');
    form.sessionEndDate = String(profile['sessionEndDate'] ?? payload['endDate'] ?? '');
    return form;
  }

  private pickCurrentSessionKey(sessions: SessionRow[]): string {
    for (const row of sessions) {
      const payload = row.payload && typeof row.payload === 'object' ? row.payload : row;
      if (payload['current'] === true) {
        return this.sessionKeyOf(row);
      }
    }
    return sessions[0] ? this.sessionKeyOf(sessions[0]) : '';
  }

  private sessionPayloadForSave(): Record<string, unknown> {
    const existing =
      this.sessions.find((s) => this.sessionKeyOf(s) === this.form.sessionKey) || {};
    const prevPayload =
      existing.payload && typeof existing.payload === 'object'
        ? { ...existing.payload }
        : { ...(existing as Record<string, unknown>) };
    delete prevPayload['id'];
    delete prevPayload['version'];
    return {
      ...prevPayload,
      definitionKey: this.form.sessionKey,
      name: String(prevPayload['name'] || this.form.sessionKey),
      current: true,
      schoolMonths: orderedSchoolMonths(this.form.schoolMonths),
      sessionStartMonth: this.form.sessionStartMonth,
      startDate: this.form.sessionStartDate,
      endDate: this.form.sessionEndDate,
    };
  }
}
