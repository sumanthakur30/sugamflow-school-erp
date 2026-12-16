import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ListStatusOption } from '../../shared/list-toolbar/list-controls';
import { ListPagerComponent } from '../../shared/list-toolbar/list-pager.component';
import { ListToolbarComponent } from '../../shared/list-toolbar/list-toolbar.component';
import { SfPageHeaderComponent } from '../../shared/ui';
import { DialogService } from '../../shared/ui/dialog.service';
import {
  SettingsContextBarComponent,
  SettingsEmptyStateComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
} from '../../shared/settings';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { screenScopeHint } from '../settings-centre/settings-screen';
import { blankCertificateTypeDraft, draftHasChanges } from './certificate-type-draft';
import { CertificatesWorkspaceComponent } from './certificates-workspace.component';

export interface CertificateTypeRow {
  id: string;
  typeKey: string;
  title: string;
  category: string;
  status: string;
  templateKey: string;
  theme?: string;
  themesSupported?: boolean;
  thumbnailBase64?: string | null;
  numberingSeriesId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  designerPath?: string;
}

interface CertificateThemeOption {
  id: string;
  label: string;
  description?: string;
}

interface CertificateTypePage {
  items: CertificateTypeRow[];
  page: number;
  size: number;
  totalElements?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  themes?: CertificateThemeOption[];
}

@Component({
  selector: 'sf-certificate-types',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsEmptyStateComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
    ListToolbarComponent,
    ListPagerComponent,
    CertificatesWorkspaceComponent,
  ],
  templateUrl: './certificate-types.component.html',
  styleUrls: ['../../shared/admin-page.scss', './certificate-types.component.scss'],
})
export class CertificateTypesComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(DialogService);
  protected readonly ctx = inject(SettingsContextService);

  /** Shell Module › Slot crumbs come from sf-certificates-workspace (PRE-HR+ Crt). */
  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Certificates', link: '/admin/certificates/dashboard' },
    { label: 'Certificate Types' },
  ];

  readonly statusOptions: ListStatusOption[] = [
    { value: '', label: 'All statuses' },
    { value: 'PUBLISHED', label: 'Published' },
    { value: 'DRAFT', label: 'Draft' },
    { value: 'ARCHIVED', label: 'Archived' },
  ];

  rows: CertificateTypeRow[] = [];
  totalElements = 0;
  pageIndex = 0;
  pageSize = 10;
  q = '';
  status = '';
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  info = signal('');
  showAdd = false;

  themes: CertificateThemeOption[] = [
    {
      id: 'classic',
      label: 'Classic',
      description: 'Clean school certificate — chrome header, single frame, signature and seal.',
    },
    {
      id: 'formal',
      label: 'Formal',
      description: 'Ornate double border — centered title, seal block (uses {key}_formal template).',
    },
  ];

  draft = blankCertificateTypeDraft();
  loadError = signal('');

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
  }

  hasUnsavedChanges(): boolean {
    return this.showAdd && draftHasChanges(this.draft);
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('certificate-types', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.loadError.set('');
    this.api
      .getPage<CertificateTypeRow>('/api/reports/certificate-types', this.pageIndex, this.pageSize, {
        q: this.q || undefined,
        status: this.status || undefined,
      })
      .subscribe({
        next: (page) => {
          const raw = page as CertificateTypePage;
          this.rows = raw.items ?? [];
          this.totalElements = raw.totalElements ?? raw.total ?? this.rows.length;
          this.pageIndex = raw.page ?? this.pageIndex;
          this.pageSize = raw.size ?? this.pageSize;
          if (raw.themes?.length) {
            this.themes = raw.themes;
          }
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.rows = [];
          this.totalElements = 0;
          this.loadError.set(err?.error?.message ?? 'Could not load certificate types.');
        },
      });
  }

  onSearch(): void {
    this.pageIndex = 0;
    this.reload();
  }

  onClear(): void {
    this.q = '';
    this.status = '';
    this.pageIndex = 0;
    this.reload();
  }

  onPageSize(size: number): void {
    this.pageSize = size;
    this.pageIndex = 0;
    this.reload();
  }

  onPage(index: number): void {
    this.pageIndex = index;
    this.reload();
  }

  openAdd(): void {
    this.showAdd = true;
    this.info.set('');
    this.error.set('');
    this.draft = blankCertificateTypeDraft();
  }

  async cancelAdd(): Promise<void> {
    if (draftHasChanges(this.draft)) {
      const discard = await this.dialog.confirm('Discard the certificate type you were adding?', {
        title: 'Unsaved changes',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        tone: 'danger',
      });
      if (!discard) {
        return;
      }
    }
    this.showAdd = false;
  }

  create(): void {
    const typeKey = this.draft.typeKey.trim();
    const title = this.draft.title.trim();
    if (!typeKey || !title) {
      this.error.set('Title and key are required.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .post<CertificateTypeRow>('/api/reports/certificate-types', {
        typeKey,
        title,
        category: this.draft.category,
        status: this.draft.status,
        theme: this.draft.theme || 'classic',
        ...(this.draft.templateKey.trim()
          ? { templateKey: this.draft.templateKey.trim() }
          : {}),
      })
      .subscribe({
        next: (row) => {
          this.busy.set(false);
          this.showAdd = false;
          this.info.set(`Created “${row.title}”. Open Edit to design the layout.`);
          this.pageIndex = 0;
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not create certificate type.');
        },
      });
  }

  setTheme(row: CertificateTypeRow, theme: string): void {
    if (!row.themesSupported || row.status === 'ARCHIVED') {
      return;
    }
    if ((row.theme || 'classic') === theme) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .put<CertificateTypeRow>(
        `/api/reports/certificate-types/${encodeURIComponent(row.typeKey)}`,
        { theme },
      )
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.info.set(
            `Theme for “${updated.title}” set to ${updated.theme || theme}.`,
          );
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not update theme.');
        },
      });
  }

  async archive(row: CertificateTypeRow): Promise<void> {
    const ok = await this.dialog.confirm(`Archive “${row.title}”? It will hide from issue pickers.`, {
      title: 'Archive certificate type',
      confirmLabel: 'Archive',
      cancelLabel: 'Keep',
      tone: 'danger',
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.api
      .post<CertificateTypeRow>(`/api/reports/certificate-types/${encodeURIComponent(row.typeKey)}/archive`, {})
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.info.set(`Archived “${row.title}”.`);
          this.reload();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.message ?? 'Could not archive certificate type.');
        },
      });
  }

  designerLink(_row: CertificateTypeRow): string[] {
    return ['/admin/reports'];
  }

  designerQuery(row: CertificateTypeRow): Record<string, string> {
    return { template: row.templateKey || row.typeKey };
  }

  /** DOC-5 — short help under the theme control. */
  themeHelp(themeId: string | null | undefined): string {
    const id = (themeId || 'classic').toLowerCase();
    const hit = this.themes.find((t) => t.id === id);
    return hit?.description || 'Theme points this type at a Classic or Formal report_template layout.';
  }

  formatWhen(raw: string | null | undefined): string {
    if (!raw) {
      return '—';
    }
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      return raw;
    }
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  get hasNext(): boolean {
    return (this.pageIndex + 1) * this.pageSize < this.totalElements;
  }
}
