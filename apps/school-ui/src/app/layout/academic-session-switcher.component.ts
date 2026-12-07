import { Component, OnInit, inject, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthSessionService } from '../core/auth-session.service';

interface SessionOption {
  key: string;
  label: string;
  current: boolean;
}

/** Academic year picker. Writes `sf.sessionId`, which the tenant interceptor sends as X-Academic-Session-Id. */
@Component({
  selector: 'sf-academic-session-switcher',
  standalone: true,
  imports: [FormsModule],
  template: `
    <label class="session-switcher">
      <span class="session-label">Session</span>
      <select
        name="academicSession"
        [ngModel]="sessionId"
        (ngModelChange)="onChange($event)"
        [disabled]="options.length < 2"
        aria-label="Academic session"
      >
        @for (option of options; track option.key) {
          <option [value]="option.key">{{ option.label }}{{ option.current ? ' (current)' : '' }}</option>
        }
      </select>
    </label>
  `,
  styles: `
    .session-switcher {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      margin: 0;
    }
    .session-label {
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--sf-chrome-ink-faint, var(--sf-neutral-400, #94a3b8));
      font-size: 0.625rem;
    }
    select {
      border: 0;
      background: transparent;
      padding: 0;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--sf-chrome-ink-secondary, var(--sf-neutral-700, #334155));
      max-width: 8rem;
      cursor: pointer;
    }
    select:disabled {
      cursor: default;
      appearance: none;
      color: var(--sf-chrome-ink-secondary, var(--sf-neutral-700, #334155));
      opacity: 1;
    }
  `,
})
export class AcademicSessionSwitcherComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);
  readonly sessionChanged = output<string>();

  sessionId = this.auth.getSessionId();
  options: SessionOption[] = [{ key: this.sessionId, label: this.sessionId, current: false }];

  ngOnInit(): void {
    forkJoin({
      settings: this.api
        .get<any[]>('/api/config/ui/academic-sessions')
        .pipe(catchError(() => of([] as any[]))),
      lifecycle: this.api
        .get<any[]>('/api/student/lifecycle/sessions')
        .pipe(catchError(() => of([] as any[]))),
    }).subscribe(({ settings, lifecycle }) => {
      const byKey = new Map<string, SessionOption>();
      for (const row of [...(settings || []), ...(lifecycle || [])]) {
        const mapped = this.mapRow(row);
        if (!mapped) continue;
        const prev = byKey.get(mapped.key);
        byKey.set(mapped.key, {
          key: mapped.key,
          label: mapped.label || prev?.label || mapped.key,
          current: mapped.current || !!prev?.current,
        });
      }
      let options = [...byKey.values()];
      if (!options.some((option) => option.key === this.sessionId)) {
        options.unshift({ key: this.sessionId, label: this.sessionId, current: false });
      }
      this.options = options;
    });
  }

  onChange(next: string): void {
    const key = (next || '').trim();
    if (!key || key === this.sessionId) return;
    this.auth.setSessionId(key);
    this.sessionId = this.auth.getSessionId();
    const label = this.options.find((option) => option.key === key)?.label || key;
    this.sessionChanged.emit(label);
  }

  private mapRow(row: any): SessionOption | null {
    const payload = row?.payload || {};
    const key = String(row?.key || row?.definitionKey || payload.key || '').trim();
    if (!key) return null;
    const label = String(row?.label || payload.name || row?.name || key).trim();
    return { key, label: label || key, current: !!(row?.current || payload.current) };
  }
}
