import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { SfFormFieldComponent, SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import { RouterLink } from '@angular/router';
import { SettingsContextBarComponent, SettingsSaveBarComponent } from '../../shared/settings';
import { DialogService } from '../../shared/ui/dialog.service';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';
import {
  ATTENDANCE_CHANNEL_OPTIONS,
  AttendanceChannel,
  AttendanceSettingsErrors,
  AttendanceSettingsForm,
  attendanceHourOptions,
  blankAttendanceSettings,
  formFromModuleSettings,
  mergeAttendanceSettings,
  validateAttendanceSettings,
} from './attendance-settings.model';
import { AttendanceWorkspaceComponent } from './attendance-workspace.component';

@Component({
  selector: 'sf-attendance-settings',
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
    AttendanceWorkspaceComponent,
  ],
  templateUrl: './attendance-settings.component.html',
  styleUrls: ['../../shared/admin-page.scss', './attendance-settings.component.scss'],
})
export class AttendanceSettingsComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);

  /** Shell Module › Slot crumbs come from sf-attendance-workspace (PRE-ATT). */
  readonly breadcrumbs: { label: string; link?: string }[] = [];

  readonly hourOptions = attendanceHourOptions();
  readonly channelOptions = ATTENDANCE_CHANNEL_OPTIONS;

  form: AttendanceSettingsForm = blankAttendanceSettings();
  errors: AttendanceSettingsErrors = {};
  loading = signal(true);
  saving = signal(false);
  saveMessage = signal('');
  saveError = signal('');
  private moduleDoc: Record<string, unknown> = {};
  /** What is stored, as last loaded or saved. The save bar counts differences from it. */
  private stored: AttendanceSettingsForm = blankAttendanceSettings();

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
  }

  unsavedCount(): number {
    return changedFormKeys(this.stored, this.form).length;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('attendance-settings', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.form = this.cloneForm(this.stored);
    this.errors = {};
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

  private cloneForm(form: AttendanceSettingsForm): AttendanceSettingsForm {
    return { ...form, rosterNotificationChannels: [...form.rosterNotificationChannels] };
  }

  channelOn(channel: AttendanceChannel): boolean {
    return this.form.rosterNotificationChannels.includes(channel);
  }

  toggleChannel(channel: AttendanceChannel, on: boolean): void {
    const current = new Set(this.form.rosterNotificationChannels);
    if (on) {
      current.add(channel);
    } else {
      current.delete(channel);
    }
    this.form.rosterNotificationChannels = this.channelOptions.filter((c) => current.has(c));
  }

  channelLabel(channel: AttendanceChannel): string {
    switch (channel) {
      case 'IN_APP':
        return 'In-app';
      case 'WHATSAPP':
        return 'WhatsApp';
      default:
        return channel;
    }
  }

  reload(): void {
    this.loading.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.api.get<Record<string, unknown>>('/api/config/modules/attendance').subscribe({
      next: (doc) => {
        this.moduleDoc = doc ?? {};
        const settings =
          doc?.['settings'] && typeof doc['settings'] === 'object'
            ? (doc['settings'] as Record<string, unknown>)
            : (doc as Record<string, unknown>);
        this.form = formFromModuleSettings(settings);
        this.stored = this.cloneForm(this.form);
        this.errors = {};
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.saveError.set(err?.error?.message ?? 'Could not load attendance settings.');
        this.form = blankAttendanceSettings();
        this.stored = this.cloneForm(this.form);
      },
    });
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    this.errors = validateAttendanceSettings(this.form);
    if (Object.keys(this.errors).length) {
      this.saveError.set('Fix the highlighted fields and try again.');
      this.saveMessage.set('');
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    const prevSettings =
      this.moduleDoc['settings'] && typeof this.moduleDoc['settings'] === 'object'
        ? (this.moduleDoc['settings'] as Record<string, unknown>)
        : {};
    const settings = mergeAttendanceSettings(prevSettings, this.form);
    const body = {
      ...this.moduleDoc,
      moduleKey: 'attendance',
      settings,
    };
    this.api.put<Record<string, unknown>>('/api/config/modules/attendance', body).subscribe({
      next: (saved) => {
        this.moduleDoc = saved ?? this.moduleDoc;
        const nextSettings =
          saved?.['settings'] && typeof saved['settings'] === 'object'
            ? (saved['settings'] as Record<string, unknown>)
            : settings;
        this.form = formFromModuleSettings(nextSettings);
        this.stored = this.cloneForm(this.form);
        this.saving.set(false);
        this.saveMessage.set('Saved. Punch, late, half-day and auto-absent rules apply to new activity.');
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message ?? 'Not saved. Check the values and try again.');
      },
    });
  }
}
