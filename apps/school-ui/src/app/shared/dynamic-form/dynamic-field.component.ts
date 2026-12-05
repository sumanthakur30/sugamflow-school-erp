import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DynamicFormField, DynamicFormValue, fieldIsMandatory } from './dynamic-form.models';
import { defaultRendererId } from './field-type-registry';

/**
 * Pluggable single-field renderer host. Uses the field-type registry to pick a built-in
 * renderer id; Admission / Public wiring lands in AM-4.
 */
@Component({
  selector: 'sf-dynamic-field',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <label class="df-field" [class.df-invalid]="!!error" [attr.data-renderer]="rendererId">
      <span class="df-label">
        {{ field.label }}
        @if (mandatory) {
          <span class="df-req" aria-hidden="true">*</span>
        }
      </span>

      @switch (rendererId) {
        @case ('checkbox') {
          <input
            type="checkbox"
            [name]="field.key"
            [ngModel]="!!value"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('textarea') {
          <textarea
            rows="3"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            [attr.placeholder]="field.placeholder || null"
            (ngModelChange)="emit($event)"
          ></textarea>
        }
        @case ('dropdown') {
          <select
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          >
            <option value="">Select</option>
            @for (opt of options; track opt) {
              <option [value]="opt">{{ opt }}</option>
            }
          </select>
        }
        @case ('radio') {
          <span class="df-radio">
            @for (opt of options; track opt) {
              <label class="df-option">
                <input
                  type="radio"
                  [name]="field.key"
                  [value]="opt"
                  [checked]="text === opt"
                  [disabled]="disabled"
                  (change)="emit(opt)"
                />
                {{ opt }}
              </label>
            }
          </span>
        }
        @case ('multi_select') {
          <span class="df-multi">
            @for (opt of options; track opt) {
              <label class="df-option">
                <input
                  type="checkbox"
                  [checked]="list.includes(opt)"
                  [disabled]="disabled"
                  (change)="toggle(opt)"
                />
                {{ opt }}
              </label>
            }
          </span>
        }
        @case ('date') {
          <input
            type="date"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('time') {
          <input
            type="time"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('email') {
          <input
            type="email"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('phone') {
          <input
            type="tel"
            inputmode="tel"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('number') {
          <input
            type="number"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emitNumber($event)"
          />
        }
        @case ('currency') {
          <input
            type="number"
            step="0.01"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            (ngModelChange)="emitNumber($event)"
          />
        }
        @case ('color') {
          <input
            type="color"
            [name]="field.key"
            [ngModel]="text || '#000000'"
            [disabled]="disabled"
            (ngModelChange)="emit($event)"
          />
        }
        @case ('image') {
          <div class="df-file">
            @if (imagePreview) {
              <img class="df-preview" [src]="imagePreview" [alt]="field.label" />
            }
            <input
              type="file"
              accept="image/*"
              [disabled]="disabled"
              (change)="onFile($event, true)"
            />
          </div>
        }
        @case ('attachment') {
          <div class="df-file">
            @if (attachmentName) {
              <span class="df-file-name">Attached: {{ attachmentName }}</span>
            }
            <input type="file" [disabled]="disabled" (change)="onFile($event, true)" />
          </div>
        }
        @case ('signature') {
          <div class="df-file">
            @if (imagePreview) {
              <img class="df-preview" [src]="imagePreview" [alt]="field.label" />
            }
            <input
              type="file"
              accept="image/*"
              [disabled]="disabled"
              (change)="onFile($event, true)"
            />
          </div>
        }
        @default {
          <input
            type="text"
            [name]="field.key"
            [ngModel]="text"
            [disabled]="disabled"
            [attr.placeholder]="field.placeholder || null"
            (ngModelChange)="emit($event)"
          />
        }
      }

      @if (field.helpText && !error) {
        <small class="df-help">{{ field.helpText }}</small>
      }
      @if (error) {
        <small class="df-err" role="alert">{{ error }}</small>
      }
    </label>
  `,
  styles: [
    `
      .df-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .df-label {
        font-weight: 600;
        font-size: 0.85rem;
      }
      .df-req {
        color: #b42318;
        margin-left: 2px;
      }
      .df-radio,
      .df-multi {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 14px;
      }
      .df-option {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        font-weight: 400;
      }
      .df-help {
        color: #667085;
      }
      .df-err {
        color: #b42318;
      }
      .df-invalid input,
      .df-invalid textarea,
      .df-invalid select {
        border-color: #f04438;
      }
      .df-preview {
        max-width: 120px;
        max-height: 120px;
        object-fit: cover;
        border-radius: 4px;
        display: block;
        margin-bottom: 6px;
      }
      .df-file {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .df-file-name {
        font-size: 0.85rem;
        color: #344054;
      }
    `,
  ],
})
export class DynamicFieldComponent {
  @Input({ required: true }) field!: DynamicFormField;
  @Input() value: DynamicFormValue = null;
  @Input() error = '';
  @Input() disabled = false;
  @Output() valueChange = new EventEmitter<DynamicFormValue>();

  get rendererId(): string {
    return this.field.rendererId || defaultRendererId(this.field.type);
  }

  get mandatory(): boolean {
    return fieldIsMandatory(this.field);
  }

  get options(): string[] {
    return this.field.options ?? [];
  }

  get text(): string {
    if (this.value == null || Array.isArray(this.value)) return '';
    return String(this.value);
  }

  get list(): string[] {
    return Array.isArray(this.value) ? this.value.map(String) : [];
  }

  get imagePreview(): string {
    const t = this.text;
    return t.startsWith('data:image/') ? t : '';
  }

  /** AM-7 — show file name for data-URL or plain name markers. */
  get attachmentName(): string {
    const t = this.text;
    if (!t) return '';
    if (t.startsWith('data:') && t.includes(';base64,')) {
      const mt = t.slice(5, t.indexOf(';')).toLowerCase();
      if (mt.includes('pdf')) return 'document.pdf';
      if (mt.startsWith('image/')) return 'image';
      return 'file';
    }
    return t;
  }

  emit(next: DynamicFormValue): void {
    this.valueChange.emit(next);
  }

  emitNumber(raw: string): void {
    if (raw === '' || raw == null) {
      this.emit(null);
      return;
    }
    const n = Number(raw);
    this.emit(Number.isNaN(n) ? raw : n);
  }

  toggle(opt: string): void {
    const current = new Set(this.list);
    if (current.has(opt)) current.delete(opt);
    else current.add(opt);
    this.emit([...current]);
  }

  onFile(event: Event, asDataUrl: boolean): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!asDataUrl) {
      this.emit(file.name);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.emit(typeof reader.result === 'string' ? reader.result : null);
    reader.readAsDataURL(file);
  }
}
