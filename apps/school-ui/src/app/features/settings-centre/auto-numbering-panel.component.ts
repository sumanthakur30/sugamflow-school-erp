import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';
import { SfBadgeComponent } from '../../shared/ui/layout-primitives.component';

interface SequenceRule {
  sequenceKey: string;
  prefix: string;
  separator: string;
  yearDigits: number;
  includeBranch: boolean;
  zeroPadWidth: number;
  resetEachSession: boolean;
  enabled: boolean;
  resolvedFrom?: string;
  preview?: string;
}

const KEYS = ['ENQUIRY', 'REGISTRATION', 'ADMISSION', 'SR', 'ROLL', 'RECEIPT'] as const;

@Component({
  selector: 'sf-auto-numbering-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, SfBadgeComponent],
  template: `
    <div class="anp">
      <div class="anp-head">
        <h3>Auto-numbering rules</h3>
        <p class="muted">Prefix, year, campus code and zero-pad for enquiry through receipt numbers. Preview updates live.</p>
      </div>
      @if (error()) {
        <div class="anp-err" role="alert">{{ error() }}</div>
      }
      <div class="anp-grid">
        @for (rule of rules(); track rule.sequenceKey) {
          <article class="anp-card">
            <header>
              <strong>{{ rule.sequenceKey }}</strong>
              @if (rule.resolvedFrom) {
                <sf-badge tone="neutral">{{ rule.resolvedFrom }}</sf-badge>
              }
            </header>
            <label>Prefix <input [(ngModel)]="rule.prefix" [disabled]="!canEdit" (ngModelChange)="preview(rule)" /></label>
            <label>Separator <input [(ngModel)]="rule.separator" [disabled]="!canEdit" (ngModelChange)="preview(rule)" /></label>
            <label>Year digits
              <select [(ngModel)]="rule.yearDigits" [disabled]="!canEdit" (ngModelChange)="preview(rule)">
                <option [ngValue]="0">0</option>
                <option [ngValue]="2">2</option>
                <option [ngValue]="4">4</option>
              </select>
            </label>
            <label>Zero-pad <input type="number" min="1" max="8" [(ngModel)]="rule.zeroPadWidth" [disabled]="!canEdit" (ngModelChange)="preview(rule)" /></label>
            <label class="check"><input type="checkbox" [(ngModel)]="rule.includeBranch" [disabled]="!canEdit" (ngModelChange)="preview(rule)" /> Include campus</label>
            <label class="check"><input type="checkbox" [(ngModel)]="rule.resetEachSession" [disabled]="!canEdit" /> Reset each session</label>
            <label class="check"><input type="checkbox" [(ngModel)]="rule.enabled" [disabled]="!canEdit" /> Enabled</label>
            <p class="preview">Preview: <strong>{{ rule.preview || '—' }}</strong></p>
            @if (canEdit) {
              <button type="button" class="btn" (click)="save(rule)" [disabled]="busyKey() === rule.sequenceKey">
                {{ busyKey() === rule.sequenceKey ? 'Saving…' : 'Save rule' }}
              </button>
            }
          </article>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .anp { margin: 1rem 0 1.5rem; }
      .anp-head h3 { margin: 0 0 0.25rem; font-size: 1.05rem; }
      .muted { color: var(--sf-muted, #64748b); margin: 0 0 0.75rem; font-size: 0.9rem; }
      .anp-err { color: #b91c1c; margin-bottom: 0.75rem; }
      .anp-grid { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
      .anp-card { border: 1px solid var(--sf-border, #e2e8f0); border-radius: 8px; padding: 0.75rem; background: var(--sf-surface, #fff); display: grid; gap: 0.4rem; }
      .anp-card header { display: flex; justify-content: space-between; align-items: center; }
      label { display: grid; gap: 0.15rem; font-size: 0.8rem; color: #475569; }
      label.check { display: flex; align-items: center; gap: 0.4rem; }
      input, select { border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.35rem 0.5rem; font: inherit; }
      .preview { margin: 0.25rem 0; font-size: 0.85rem; }
      .btn { border: 1px solid #cbd5e1; background: #0f766e; color: #fff; border-radius: 6px; padding: 0.4rem 0.7rem; cursor: pointer; }
    `,
  ],
})
export class AutoNumberingPanelComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);

  readonly canEdit = ['SHOP_OWNER', 'OWNER', 'SCHOOL_OWNER', 'SUPER_ADMIN', 'ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(
    (this.auth.getRole() || '').toUpperCase().replace(/\s+/g, '_'),
  );
  readonly rules = signal<SequenceRule[]>([]);
  readonly error = signal('');
  readonly busyKey = signal('');

  ngOnInit(): void {
    this.api.get<any[]>('/api/student/sequence-rules').subscribe({
      next: (rows) => {
        const byKey = new Map((rows || []).map((r) => [String(r.sequenceKey || r.key).toUpperCase(), r]));
        const list: SequenceRule[] = KEYS.map((key) => {
          const row = byKey.get(key) || {};
          const rule: SequenceRule = {
            sequenceKey: key,
            prefix: String(row.prefix ?? defaultPrefix(key)),
            separator: String(row.separator ?? '-'),
            yearDigits: Number(row.yearDigits ?? 4),
            includeBranch: row.includeBranch !== false,
            zeroPadWidth: Number(row.zeroPadWidth ?? 4),
            resetEachSession: row.resetEachSession !== false,
            enabled: row.enabled !== false,
            resolvedFrom: row.resolvedFrom,
          };
          this.preview(rule);
          return rule;
        });
        this.rules.set(list);
      },
      error: () => {
        // Fallback local previews when student-service is offline.
        this.rules.set(
          KEYS.map((key) => {
            const rule: SequenceRule = {
              sequenceKey: key,
              prefix: defaultPrefix(key),
              separator: '-',
              yearDigits: 4,
              includeBranch: true,
              zeroPadWidth: 4,
              resetEachSession: true,
              enabled: true,
              resolvedFrom: 'DEFAULT',
            };
            this.preview(rule);
            return rule;
          }),
        );
        this.error.set('Live sequence rules unavailable — showing defaults until student-service responds.');
      },
    });
  }

  preview(rule: SequenceRule): void {
    const year = rule.yearDigits === 0 ? '' : rule.yearDigits === 2 ? '26' : '2026';
    const branch = rule.includeBranch ? `${rule.separator}MAIN` : '';
    const seq = String(42).padStart(Math.max(1, rule.zeroPadWidth || 4), '0');
    const parts = [rule.prefix, year].filter(Boolean).join(rule.separator || '');
    rule.preview = `${parts}${branch}${rule.separator || ''}${seq}`;
    this.api
      .get<{ preview?: string; value?: string }>(
        `/api/student/sequence-rules/${rule.sequenceKey}/preview?seq=42`,
      )
      .subscribe({
        next: (res) => {
          rule.preview = res?.preview || res?.value || rule.preview;
          this.rules.update((all) => [...all]);
        },
        error: () => this.rules.update((all) => [...all]),
      });
  }

  save(rule: SequenceRule): void {
    this.busyKey.set(rule.sequenceKey);
    this.error.set('');
    this.api
      .put(`/api/student/sequence-rules/${rule.sequenceKey}`, {
        prefix: rule.prefix,
        separator: rule.separator,
        yearDigits: rule.yearDigits,
        includeBranch: rule.includeBranch,
        zeroPadWidth: rule.zeroPadWidth,
        resetEachSession: rule.resetEachSession,
        enabled: rule.enabled,
      })
      .subscribe({
        next: () => {
          this.busyKey.set('');
          this.preview(rule);
        },
        error: (err) => {
          this.busyKey.set('');
          this.error.set(err?.error?.message ?? `Could not save ${rule.sequenceKey}.`);
        },
      });
  }
}

function defaultPrefix(key: string): string {
  switch (key) {
    case 'ENQUIRY':
      return 'ENQ';
    case 'REGISTRATION':
      return 'REG';
    case 'ADMISSION':
      return 'ADM';
    case 'SR':
      return 'SR';
    case 'ROLL':
      return 'ROLL';
    case 'RECEIPT':
      return 'RCP';
    default:
      return key.slice(0, 3);
  }
}
