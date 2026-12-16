import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import {
  SettingsContextBarComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
  SettingsSaveBarComponent,
} from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';

@Component({
  selector: 'sf-localization',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
  ],
  templateUrl: './localization.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class LocalizationComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Language & regional formats' },
  ];

  locale: any = null;
  loading = signal(true);
  saving = signal(false);
  loadError = signal('');
  saveError = signal('');
  saveMessage = signal('');
  private stored: Record<string, unknown> = {};

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.get<any>('/api/config/localization').subscribe({
      next: (l) => {
        this.locale = l;
        this.stored = this.copy(l);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.error?.message ?? 'Could not load language and regional formats.');
      },
    });
  }

  unsavedCount(): number {
    return this.locale ? changedFormKeys(this.stored, this.locale).length : 0;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('localization', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.locale = this.copy(this.stored);
    this.saveError.set('');
    this.saveMessage.set('');
  }

  save(): void {
    if (this.saving() || !this.locale) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.api.put<any>('/api/config/localization', this.locale).subscribe({
      next: (l) => {
        this.locale = l;
        this.stored = this.copy(l);
        this.saving.set(false);
        this.saveMessage.set('Language and regional formats saved.');
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message ?? 'Not saved. Check the values and try again.');
      },
    });
  }

  private copy(value: any): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value ?? {}));
  }
}
