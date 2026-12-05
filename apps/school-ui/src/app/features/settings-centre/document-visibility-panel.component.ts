import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

const DOCS = [
  { key: 'idCard', label: 'ID Card' },
  { key: 'admitCard', label: 'Admit Card' },
  { key: 'marksheet', label: 'Marksheet' },
  { key: 'transferCertificate', label: 'Transfer Certificate' },
  { key: 'receipt', label: 'Receipt' },
] as const;

const FLAGS = [
  { suffix: 'ShowLogo', label: 'Logo' },
  { suffix: 'ShowAddress', label: 'Address' },
  { suffix: 'ShowAffiliation', label: 'Affiliation' },
  { suffix: 'ShowWatermark', label: 'Watermark' },
] as const;

@Component({
  selector: 'sf-document-visibility-panel',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dvp">
      <h3>Document visibility matrix</h3>
      <p class="muted">Toggle logo, address, affiliation and watermark per printed document.</p>
      <table>
        <thead>
          <tr>
            <th>Document</th>
            @for (f of flags; track f.suffix) {
              <th>{{ f.label }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (d of docs; track d.key) {
            <tr>
              <td>{{ d.label }}</td>
              @for (f of flags; track f.suffix) {
                <td>
                  <input
                    type="checkbox"
                    [checked]="isOn(d.key, f.suffix)"
                    [disabled]="!canEdit"
                    (change)="toggle(d.key, f.suffix, $any($event.target).checked)"
                  />
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: [
    `
      .dvp { margin: 1rem 0; }
      h3 { margin: 0 0 0.25rem; font-size: 1.05rem; }
      .muted { color: #64748b; font-size: 0.9rem; margin: 0 0 0.75rem; }
      table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
      th, td { border-bottom: 1px solid #e2e8f0; padding: 0.45rem; text-align: left; }
    `,
  ],
})
export class DocumentVisibilityPanelComponent {
  @Input({ required: true }) values: Record<string, unknown> = {};
  @Input() canEdit = false;
  @Input() onChange: ((key: string, value: boolean) => void) | null = null;

  readonly docs = DOCS;
  readonly flags = FLAGS;

  isOn(doc: string, suffix: string): boolean {
    const key = doc + suffix;
    const v = this.values?.[key];
    if (v === undefined || v === null) {
      return suffix !== 'ShowWatermark';
    }
    return v === true;
  }

  toggle(doc: string, suffix: string, on: boolean): void {
    this.onChange?.(doc + suffix, on);
  }
}
