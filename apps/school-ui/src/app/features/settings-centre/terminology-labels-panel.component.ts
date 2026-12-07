import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { TerminologyService } from '../../core/terminology.service';
import { mapHttpError } from '../../shared/ui/http-error.util';
import { canEditSettings } from './settings-categories';
import {
  TerminologyDetail,
  TerminologyRow,
  buildTerminologySaveBody,
  defaultPlural,
  humanizeTerminologyKey,
  rowsFromDetail,
} from './terminology-labels.util';

const MAX_LEN = 64;

@Component({
  selector: 'sf-terminology-labels-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="tlp" id="terminology">
      <div class="tlp-head">
        <h3>Terminology &amp; Labels</h3>
        <p class="muted">
          Chrome nouns for Exam Marks, Fees, Admission, Directory and Class &amp; Section Management.
          Singular drives dropdown titles; plural is used in lists and counts. Structural class
          names (Grade 7) still come from
          <a routerLink="/admin/academic">Class &amp; Section Management</a>.
        </p>
      </div>

      @if (error()) {
        <div class="err" role="alert">{{ error() }}</div>
      }
      @if (message()) {
        <div class="ok" role="status">{{ message() }}</div>
      }

      @if (loading()) {
        <p class="muted">Loading labels…</p>
      } @else {
        <div class="preview" aria-label="Live preview">
          <span class="preview-label">Preview</span>
          <span class="preview-strip">{{ previewStrip() }}</span>
        </div>

        @if (!canEdit) {
          <div class="note" role="note">
            View only — need a config-admin role or MANAGE_INSTITUTION_SETTINGS to edit.
          </div>
        }

        <div class="meta muted">
          Mode {{ institutionMode() || 'SCHOOL_K12' }}
          @if (dirty()) {
            · unsaved changes
          }
        </div>

        <table>
          <thead>
            <tr>
              <th>Key</th>
              <th>Singular</th>
              <th>Plural</th>
              <th>Default</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.key) {
              <tr>
                <td>
                  <code>{{ row.key }}</code>
                  <div class="key-label">{{ humanize(row.key) }}</div>
                </td>
                <td>
                  <input
                    [(ngModel)]="row.singular"
                    [name]="'sing-' + row.key"
                    [disabled]="!canEdit || busy()"
                    maxlength="64"
                    (ngModelChange)="touch()"
                  />
                </td>
                <td>
                  <input
                    [(ngModel)]="row.plural"
                    [name]="'plur-' + row.key"
                    [disabled]="!canEdit || busy()"
                    maxlength="64"
                    [placeholder]="defaultPlural(row.singular || row.defaultSingular)"
                    (ngModelChange)="touch()"
                  />
                </td>
                <td class="muted">
                  {{ row.defaultSingular }}
                  <span class="sep">/</span>
                  {{ defaultPlural(row.defaultSingular) }}
                </td>
              </tr>
            }
          </tbody>
        </table>

        @if (canEdit) {
          <div class="actions">
            <button type="button" class="btn" (click)="save()" [disabled]="busy() || !dirty()">
              {{ busy() ? 'Saving…' : 'Save labels' }}
            </button>
            <button type="button" class="btn ghost" (click)="resetToDefaults()" [disabled]="busy()">
              Reset to mode defaults
            </button>
            <button type="button" class="btn ghost" (click)="reload()" [disabled]="busy()">
              Reload
            </button>
          </div>
        }
      }
    </div>
  `,
  styles: [
    `
      .tlp { margin: 1rem 0 1.5rem; padding: 0.85rem 1rem; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; }
      .tlp-head h3 { margin: 0 0 0.25rem; font-size: 1.05rem; }
      .muted { color: #64748b; margin: 0 0 0.75rem; font-size: 0.9rem; }
      .err { color: #b91c1c; margin-bottom: 0.5rem; }
      .ok { color: #047857; margin-bottom: 0.5rem; }
      .note { background: #eff6ff; color: #1e3a8a; padding: 0.55rem 0.7rem; border-radius: 8px; margin-bottom: 0.75rem; font-size: 0.88rem; }
      .preview { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: baseline; margin: 0 0 0.85rem; padding: 0.55rem 0.7rem; border-radius: 8px; background: #f8fafc; border: 1px dashed #cbd5e1; }
      .preview-label { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; }
      .preview-strip { font-size: 0.95rem; color: #0f172a; }
      .meta { margin: 0 0 0.5rem; font-size: 0.82rem; }
      table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
      th, td { border-bottom: 1px solid #e2e8f0; padding: 0.45rem 0.35rem; text-align: left; vertical-align: top; }
      th { font-size: 0.78rem; color: #64748b; font-weight: 600; }
      code { font-size: 0.78rem; background: #f1f5f9; padding: 0.1rem 0.3rem; border-radius: 4px; }
      .key-label { font-size: 0.78rem; color: #64748b; margin-top: 0.15rem; }
      input { width: 100%; max-width: 12rem; border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.35rem 0.5rem; font: inherit; }
      .sep { margin: 0 0.2rem; color: #94a3b8; }
      .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.85rem; }
      .btn { border: 0; background: #0f766e; color: #fff; border-radius: 6px; padding: 0.45rem 0.8rem; cursor: pointer; }
      .btn:disabled { opacity: 0.55; cursor: not-allowed; }
      .btn.ghost { background: #f1f5f9; color: #0f172a; }
      @media (max-width: 720px) {
        input { max-width: none; }
        th:nth-child(4), td:nth-child(4) { display: none; }
      }
    `,
  ],
})
export class TerminologyLabelsPanelComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly terminology = inject(TerminologyService);

  readonly canEdit = canEditSettings(this.auth.getRole(), this.auth.getPermissions());

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly dirty = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly institutionMode = signal('SCHOOL_K12');
  readonly rows = signal<TerminologyRow[]>([]);

  readonly previewStrip = computed(() => {
    const pick = ['class', 'section', 'rollNo', 'student']
      .map((key) => this.rows().find((r) => r.key === key))
      .filter((r): r is TerminologyRow => !!r)
      .map((r) => {
        const singular = (r.singular || r.defaultSingular).trim();
        const plural = (r.plural || defaultPlural(singular)).trim();
        return `${singular} / ${plural}`;
      });
    return pick.join(' · ') || '—';
  });

  ngOnInit(): void {
    this.reload();
  }

  humanize(key: string): string {
    return humanizeTerminologyKey(key);
  }

  defaultPlural(singular: string): string {
    return defaultPlural(singular);
  }

  touch(): void {
    this.dirty.set(true);
    this.message.set('');
  }

  reload(): void {
    this.loading.set(true);
    this.error.set('');
    this.message.set('');
    this.api.get<TerminologyDetail>('/api/config/institution/terminology?detail=true').subscribe({
      next: (detail) => {
        this.institutionMode.set(String(detail?.institutionMode || 'SCHOOL_K12'));
        this.rows.set(rowsFromDetail(detail));
        this.dirty.set(false);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(mapHttpError(err, 'Could not load terminology.').message);
      },
    });
  }

  save(): void {
    if (!this.canEdit) return;
    const body = buildTerminologySaveBody(this.rows());
    for (const row of this.rows()) {
      if ((row.singular || '').length > MAX_LEN || (row.plural || '').length > MAX_LEN) {
        this.error.set(`Labels must be at most ${MAX_LEN} characters.`);
        return;
      }
      if (/[<>]/.test(row.singular || '') || /[<>]/.test(row.plural || '')) {
        this.error.set('Labels must not contain < or >.');
        return;
      }
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.api.put<TerminologyDetail>('/api/config/institution/terminology', body).subscribe({
      next: (detail) => {
        this.busy.set(false);
        this.institutionMode.set(String(detail?.institutionMode || this.institutionMode()));
        this.rows.set(rowsFromDetail(detail));
        this.dirty.set(false);
        this.message.set('Terminology labels saved for this campus.');
        this.terminology.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not save terminology.').message);
      },
    });
  }

  resetToDefaults(): void {
    if (!this.canEdit) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.api.put<TerminologyDetail>('/api/config/institution/terminology', { reset: true }).subscribe({
      next: (detail) => {
        this.busy.set(false);
        this.rows.set(rowsFromDetail(detail));
        this.dirty.set(false);
        this.message.set('Reset to mode defaults.');
        this.terminology.reload();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(mapHttpError(err, 'Could not reset terminology.').message);
      },
    });
  }
}
