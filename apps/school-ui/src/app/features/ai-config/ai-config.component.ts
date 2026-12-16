import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import {
  SettingsContextBarComponent,
  SettingsEmptyStateComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
  SettingsSaveBarComponent,
} from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { changedFormKeys, screenScopeHint } from '../settings-centre/settings-screen';

@Component({
  selector: 'sf-ai-config',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsSaveBarComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
    SettingsEmptyStateComponent,
  ],
  templateUrl: './ai-config.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class AiConfigComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'AI features' },
  ];

  flags: Record<string, boolean> = {};
  loading = signal(true);
  saving = signal(false);
  loadError = signal('');
  saveError = signal('');
  saveMessage = signal('');
  private stored: Record<string, boolean> = {};

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.get<Record<string, boolean>>('/api/config/ui/ai').subscribe({
      next: (f) => {
        this.flags = f ?? {};
        this.stored = { ...this.flags };
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.error?.message ?? 'Could not load the AI switches.');
      },
    });
  }

  entries(): [string, boolean][] {
    return Object.entries(this.flags) as [string, boolean][];
  }

  unsavedCount(): number {
    return changedFormKeys(this.stored, this.flags).length;
  }

  hasUnsavedChanges(): boolean {
    return this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('ai-config', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.flags = { ...this.stored };
    this.saveError.set('');
    this.saveMessage.set('');
  }

  save(): void {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.saveMessage.set('');
    this.api.put<Record<string, boolean>>('/api/config/ui/ai', this.flags).subscribe({
      next: (f) => {
        this.flags = f ?? this.flags;
        this.stored = { ...this.flags };
        this.saving.set(false);
        this.saveMessage.set('AI configuration saved.');
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.error?.message ?? 'Not saved. Try again.');
      },
    });
  }
}
