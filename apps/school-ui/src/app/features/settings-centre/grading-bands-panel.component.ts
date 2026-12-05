import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthSessionService } from '../../core/auth-session.service';

interface Band {
  minPercentage: number;
  grade: string;
  gradePoint: number;
  pass: boolean;
}

@Component({
  selector: 'sf-grading-bands-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="gbp">
      <div class="gbp-head">
        <h3>Grading scale &amp; bands</h3>
        <p class="muted">Used by marksheets and bulk marks entry. Copy from a previous session when starting a new year.</p>
      </div>
      @if (error()) {
        <div class="err" role="alert">{{ error() }}</div>
      }
      @if (message()) {
        <div class="ok" role="status">{{ message() }}</div>
      }
      <div class="row">
        <label>Scheme name <input [(ngModel)]="name" [disabled]="!canEdit" /></label>
        <label>Default max marks <input type="number" [(ngModel)]="maxMarks" [disabled]="!canEdit" /></label>
        <label>Passing marks <input type="number" [(ngModel)]="passingMarks" [disabled]="!canEdit" /></label>
      </div>
      <table>
        <thead>
          <tr><th>Min %</th><th>Grade</th><th>Points</th><th>Pass</th><th></th></tr>
        </thead>
        <tbody>
          @for (b of bands(); track $index; let i = $index) {
            <tr>
              <td><input type="number" [(ngModel)]="b.minPercentage" [disabled]="!canEdit" /></td>
              <td><input [(ngModel)]="b.grade" [disabled]="!canEdit" /></td>
              <td><input type="number" [(ngModel)]="b.gradePoint" [disabled]="!canEdit" /></td>
              <td><input type="checkbox" [(ngModel)]="b.pass" [disabled]="!canEdit" /></td>
              <td>
                @if (canEdit) {
                  <button type="button" class="link" (click)="remove(i)">Remove</button>
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (canEdit) {
        <div class="actions">
          <button type="button" class="btn ghost" (click)="addBand()">Add band</button>
          <label class="inline">Copy from session
            <input [(ngModel)]="copyFromSession" placeholder="2024-25" />
          </label>
          <button type="button" class="btn ghost" (click)="copyFrom()" [disabled]="!copyFromSession || busy()">Copy</button>
          <button type="button" class="btn" (click)="save()" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save grading scale' }}</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .gbp { margin: 1rem 0 1.5rem; }
      .gbp-head h3 { margin: 0 0 0.25rem; font-size: 1.05rem; }
      .muted { color: #64748b; margin: 0 0 0.75rem; font-size: 0.9rem; }
      .err { color: #b91c1c; } .ok { color: #047857; }
      .row { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 0.75rem; }
      label { display: grid; gap: 0.2rem; font-size: 0.8rem; color: #475569; }
      label.inline { display: flex; align-items: center; gap: 0.4rem; }
      input { border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.35rem 0.5rem; font: inherit; max-width: 8rem; }
      table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
      th, td { border-bottom: 1px solid #e2e8f0; padding: 0.35rem; text-align: left; }
      .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; align-items: center; }
      .btn { border: 0; background: #0f766e; color: #fff; border-radius: 6px; padding: 0.45rem 0.8rem; cursor: pointer; }
      .btn.ghost { background: #f1f5f9; color: #0f172a; }
      .link { background: none; border: 0; color: #b91c1c; cursor: pointer; }
    `,
  ],
})
export class GradingBandsPanelComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthSessionService);

  readonly canEdit = ['SHOP_OWNER', 'OWNER', 'SCHOOL_OWNER', 'SUPER_ADMIN', 'ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(
    (this.auth.getRole() || '').toUpperCase().replace(/\s+/g, '_'),
  );

  name = 'Default';
  maxMarks = 100;
  passingMarks = 33;
  copyFromSession = '';
  schemeId = '';
  readonly bands = signal<Band[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');

  ngOnInit(): void {
    this.api.get<any>('/api/exam/grading-schemes/defaults').subscribe({
      next: (d) => {
        this.maxMarks = Number(d?.maxMarks ?? 100);
        this.passingMarks = Number(d?.passingMarks ?? 33);
        if (Array.isArray(d?.bands) && d.bands.length) {
          this.bands.set(d.bands.map(normalizeBand));
        }
      },
      error: () => this.bands.set(defaultBands()),
    });
    this.api.get<any>('/api/exam/grading-schemes/active').subscribe({
      next: (active) => {
        if (Array.isArray(active?.bands) && active.bands.length) {
          this.bands.set(active.bands.map(normalizeBand));
        }
      },
      error: () => undefined,
    });
    this.api.get<any[]>('/api/exam/grading-schemes').subscribe({
      next: (rows) => {
        const first = (rows || [])[0];
        if (first) {
          this.schemeId = first.id;
          this.name = first.name || this.name;
          if (Array.isArray(first.bands)) {
            this.bands.set(first.bands.map(normalizeBand));
          }
        }
      },
      error: () => undefined,
    });
  }

  addBand(): void {
    this.bands.update((all) => [...all, { minPercentage: 0, grade: 'F', gradePoint: 0, pass: false }]);
  }

  remove(i: number): void {
    this.bands.update((all) => all.filter((_, idx) => idx !== i));
  }

  save(): void {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    const body = {
      id: this.schemeId || undefined,
      name: this.name,
      academicSessionId: this.auth.getSessionId() || undefined,
      bands: this.bands(),
      active: true,
    };
    const req = this.schemeId
      ? this.api.put(`/api/exam/grading-schemes/${this.schemeId}`, body)
      : this.api.post('/api/exam/grading-schemes', body);
    req.subscribe({
      next: (saved: any) => {
        this.busy.set(false);
        this.schemeId = saved?.id || this.schemeId;
        this.message.set('Grading scale saved.');
        this.persistExamDefaults();
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.message ?? 'Could not save grading scale.');
      },
    });
  }

  copyFrom(): void {
    if (!this.schemeId || !this.copyFromSession) {
      // Create from active then copy — if no id, save first into target by posting with session.
      this.api
        .post('/api/exam/grading-schemes', {
          name: this.name,
          academicSessionId: this.copyFromSession,
          bands: this.bands(),
          active: true,
        })
        .subscribe({
          next: () => this.message.set(`Copied bands into session ${this.copyFromSession}.`),
          error: (err) => this.error.set(err?.error?.message ?? 'Copy failed.'),
        });
      return;
    }
    this.api
      .post(`/api/exam/grading-schemes/${this.schemeId}/copy-to-session`, {
        academicSessionId: this.copyFromSession,
        active: true,
      })
      .subscribe({
        next: () => this.message.set(`Copied into session ${this.copyFromSession}.`),
        error: (err) => this.error.set(err?.error?.message ?? 'Copy failed.'),
      });
  }

  private persistExamDefaults(): void {
    this.api.get<any>('/api/config/modules/exam').subscribe({
      next: (doc) => {
        const settings = { ...(doc?.settings || {}), defaultMaxMarks: this.maxMarks, defaultPassingMarks: this.passingMarks };
        this.api.put('/api/config/modules/exam', { ...doc, settings }).subscribe({ next: () => undefined, error: () => undefined });
      },
      error: () => undefined,
    });
  }
}

function normalizeBand(raw: any): Band {
  return {
    minPercentage: Number(raw?.minPercentage ?? 0),
    grade: String(raw?.grade ?? ''),
    gradePoint: Number(raw?.gradePoint ?? 0),
    pass: raw?.pass !== false && String(raw?.grade).toUpperCase() !== 'F',
  };
}

function defaultBands(): Band[] {
  return [
    { minPercentage: 90, grade: 'A+', gradePoint: 10, pass: true },
    { minPercentage: 80, grade: 'A', gradePoint: 9, pass: true },
    { minPercentage: 70, grade: 'B+', gradePoint: 8, pass: true },
    { minPercentage: 60, grade: 'B', gradePoint: 7, pass: true },
    { minPercentage: 50, grade: 'C', gradePoint: 6, pass: true },
    { minPercentage: 40, grade: 'D', gradePoint: 5, pass: true },
    { minPercentage: 33, grade: 'E', gradePoint: 4, pass: true },
    { minPercentage: 0, grade: 'F', gradePoint: 0, pass: false },
  ];
}
