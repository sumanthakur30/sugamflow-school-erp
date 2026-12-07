import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { SfFormFieldComponent, SfPageHeaderComponent, SfSkeletonComponent } from '../../shared/ui';
import { RouterLink } from '@angular/router';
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
    AttendanceWorkspaceComponent,
  ],
  templateUrl: './attendance-settings.component.html',
  styleUrls: ['../../shared/admin-page.scss', './attendance-settings.component.scss'],
})
export class AttendanceSettingsComponent implements OnInit {
  private readonly api = inject(ApiService);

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

  ngOnInit(): void {
    this.reload();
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
        this.errors = {};
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.saveError.set(err?.error?.message ?? 'Could not load attendance settings.');
        this.form = blankAttendanceSettings();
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
