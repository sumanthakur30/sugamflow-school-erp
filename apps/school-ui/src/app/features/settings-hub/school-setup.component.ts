import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { concat, of } from 'rxjs';
import { catchError, map, toArray } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { SettingsContextBarComponent, SettingsSaveBarComponent } from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { screenScopeHint } from '../settings-centre/settings-screen';
import { previewAdmissionNumber } from './admission-number.util';
import { SchoolSetupForm, SetupSaveResult, setupChangeCount, setupChanges, summariseSetupSave } from './school-setup.util';

@Component({
  selector: 'sf-school-setup',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
  ],
  templateUrl: './school-setup.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class SchoolSetupComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'School setup' },
  ];

  busy = signal(false);
  error = signal('');
  message = signal('');
  sessionId = '';
  private themeDoc: Record<string, unknown> | null = null;
  private admissionDoc: Record<string, unknown> | null = null;

  schoolName = '';
  prefix = 'ADM';
  separator = '-';
  yearDigits = 4;
  includeBranch = true;
  width = 4;

  /** What is stored, as last loaded or saved. */
  private stored: SchoolSetupForm = this.current();

  ngOnInit(): void {
    this.sessionId = this.auth.getSessionId();
    this.ctx.loadCampusName();
    this.api.get<any>('/api/config/design-studio/theme').subscribe({
      next: (theme) => {
        this.themeDoc = theme;
        this.schoolName = String(theme?.branding?.schoolName || '');
        this.stored = { ...this.stored, schoolName: this.schoolName };
      },
      error: () => {
        this.schoolName = '';
      },
    });
    this.api.get<any>('/api/config/modules/admission').subscribe({
      next: (doc) => {
        this.admissionDoc = doc;
        const settings = (doc?.settings ?? {}) as Record<string, unknown>;
        this.prefix = String(settings['admissionNoPrefix'] ?? 'ADM');
        this.separator = String(settings['admissionNoSeparator'] ?? '-');
        this.yearDigits = Number(settings['admissionNoYearDigits'] ?? 4);
        this.includeBranch = settings['admissionNoIncludeBranch'] !== false;
        this.width = Number(settings['admissionNoWidth'] ?? 4);
        const now = this.current();
        this.stored = { ...this.stored, ...now, schoolName: this.stored.schoolName };
      },
      error: () => {
        this.error.set('Admission settings could not be loaded.');
      },
    });
  }

  private current(): SchoolSetupForm {
    return {
      schoolName: this.schoolName,
      prefix: this.prefix,
      separator: this.separator,
      yearDigits: Number(this.yearDigits),
      includeBranch: this.includeBranch,
      width: Number(this.width),
    };
  }

  unsavedCount(): number {
    return setupChangeCount(setupChanges(this.stored, this.current()));
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('school-setup', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    const s = this.stored;
    this.schoolName = s.schoolName;
    this.prefix = s.prefix;
    this.separator = s.separator;
    this.yearDigits = s.yearDigits;
    this.includeBranch = s.includeBranch;
    this.width = s.width;
    this.error.set('');
    this.message.set('');
  }

  preview(): string {
    return previewAdmissionNumber(
      {
        admissionNoPrefix: this.prefix,
        admissionNoSeparator: this.separator,
        admissionNoYearDigits: Number(this.yearDigits),
        admissionNoIncludeBranch: this.includeBranch,
        admissionNoWidth: Number(this.width),
      },
      'MAIN',
      1,
    );
  }

  /** Saves each part that has edits, school name first, with the same request as before. */
  save(): void {
    if (this.busy()) {
      return;
    }
    const changes = setupChanges(this.stored, this.current());
    const saveName = changes.name;
    const saveAdmission = changes.admissionKeys.length > 0;
    if (!saveName && !saveAdmission) {
      return;
    }
    if (saveName && !this.schoolName.trim()) {
      this.error.set('Enter the school name.');
      return;
    }
    if (saveAdmission && !this.admissionDoc) {
      this.error.set('Admission settings are not loaded yet.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    const steps = [];
    if (saveName) {
      steps.push(this.saveSchoolName());
    }
    if (saveAdmission) {
      steps.push(this.saveAdmissionFormat());
    }
    concat(...steps)
      .pipe(toArray())
      .subscribe((results) => {
        this.busy.set(false);
        const summary = summariseSetupSave(results);
        this.error.set(summary.error);
        this.message.set(summary.error ? '' : summary.message);
      });
  }

  private saveSchoolName() {
    const name = this.schoolName.trim();
    const theme = {
      ...(this.themeDoc || {}),
      branding: {
        ...((this.themeDoc?.['branding'] as Record<string, unknown>) || {}),
        schoolName: name,
      },
    };
    return this.api.put('/api/config/design-studio/theme', theme).pipe(
      map((saved): SetupSaveResult => {
        this.themeDoc = saved as Record<string, unknown>;
        this.stored = { ...this.stored, schoolName: this.schoolName };
        return { part: 'name', ok: true, message: 'School name saved.' };
      }),
      catchError((err) =>
        of<SetupSaveResult>({ part: 'name', ok: false, message: err?.error?.message ?? 'School name was not saved.' }),
      ),
    );
  }

  private saveAdmissionFormat() {
    const settings = {
      ...((this.admissionDoc!['settings'] as Record<string, unknown>) ?? {}),
      admissionNoPrefix: this.prefix.trim() || 'ADM',
      admissionNoSeparator: this.separator.trim() || '-',
      admissionNoYearDigits: Number(this.yearDigits),
      admissionNoIncludeBranch: this.includeBranch,
      admissionNoWidth: Number(this.width),
      generateAdmissionNo: true,
    };
    return this.api
      .put('/api/config/modules/admission', {
        ...this.admissionDoc,
        moduleKey: 'admission',
        settings,
      })
      .pipe(
        map((saved): SetupSaveResult => {
          this.admissionDoc = saved as Record<string, unknown>;
          const now = this.current();
          this.stored = { ...now, schoolName: this.stored.schoolName };
          return {
            part: 'admission',
            ok: true,
            message: `Admission format saved. The next generated number looks like ${this.preview()}. Numbers already issued stay as they are.`,
          };
        }),
        catchError((err) =>
          of<SetupSaveResult>({
            part: 'admission',
            ok: false,
            message: err?.error?.message ?? 'Admission number format was not saved.',
          }),
        ),
      );
  }
}
