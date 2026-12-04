import { Component, OnInit, inject, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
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
      color: #94a3b8;
      font-size: 0.625rem;
    }
    select {
      border: 0;
      background: transparent;
      padding: 0;
      font-size: 0.75rem;
      font-weight: 600;
      color: #334155;
      max-width: 8rem;
      cursor: pointer;
    }
    select:disabled {
      cursor: default;
      appearance: none;
      color: #334155;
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
    this.api
      .get<any[]>('/api/student/lifecycle/sessions')
      .pipe(catchError(() => of([] as any[])))
      .subscribe((rows) => {
        const options = (rows || [])
          .map((row) => {
            const payload = row?.payload || {};
            const key = String(row?.definitionKey || row?.key || payload.key || '').trim();
            const label = String(payload.name || row?.label || row?.name || key).trim();
            return { key, label: label || key, current: !!payload.current };
          })
          .filter((option) => option.key);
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
}
