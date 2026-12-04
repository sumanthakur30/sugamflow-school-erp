import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomFieldDef, CustomFieldValue, isGovernmentId, isSensitive } from './custom-field.util';

@Component({
  selector: 'sf-custom-field-input',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <label class="cf-field" [class.cf-error]="!!error">
      <span class="cf-label">{{ def.label }}@if (def.required) {<span aria-hidden="true"> *</span>}</span>
      @switch (def.type) {
        @case ('LONG_TEXT') {
          <textarea
            rows="3"
            [name]="'cf_' + def.key"
            [ngModel]="text"
            (ngModelChange)="set($event)"
            (blur)="blurred.emit()"
          ></textarea>
        }
        @case ('DROPDOWN') {
          <select [name]="'cf_' + def.key" [ngModel]="text" (ngModelChange)="set($event)" (blur)="blurred.emit()">
            <option value="">Select</option>
            @for (o of def.options ?? []; track o) {
              <option [value]="o">{{ o }}</option>
            }
          </select>
        }
        @case ('YES_NO') {
          <select [name]="'cf_' + def.key" [ngModel]="yesNo" (ngModelChange)="set($event)" (blur)="blurred.emit()">
            <option value="">Select</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        }
        @case ('MULTI_SELECT') {
          <span class="cf-multi">
            @for (o of def.options ?? []; track o) {
              <label class="cf-check">
                <input type="checkbox" [checked]="list.includes(o)" (change)="toggle(o)" />
                {{ o }}
              </label>
            }
          </span>
        }
        @default {
          <input
            [name]="'cf_' + def.key"
            [type]="inputType"
            [attr.inputmode]="inputMode"
            [attr.autocomplete]="sensitive ? 'off' : null"
            [attr.maxlength]="maxLength"
            [ngModel]="text"
            (ngModelChange)="set($event)"
            (blur)="blurred.emit()"
          />
        }
      }
      @if (def.helpText && !error) {
        <small class="cf-help">{{ def.helpText }}</small>
      }
      @if (sensitive && !error) {
        <small class="cf-help">Private. Shown masked to staff without access.</small>
      }
      @if (error) {
        <small class="cf-err" role="alert">{{ error }}</small>
      }
    </label>
  `,
  styles: [
    `
      .cf-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .cf-label {
        font-weight: 600;
        font-size: 0.85rem;
      }
      .cf-multi {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 14px;
      }
      .cf-check {
        display: inline-flex;
        gap: 4px;
        align-items: center;
        font-weight: 400;
      }
      .cf-help {
        color: #667085;
      }
      .cf-err {
        color: #b42318;
      }
      .cf-error input,
      .cf-error select,
      .cf-error textarea {
        border-color: #b42318;
      }
    `,
  ],
})
export class CustomFieldInputComponent {
  @Input({ required: true }) def!: CustomFieldDef;
  @Input() value: CustomFieldValue = '';
  @Input() error = '';
  @Output() valueChange = new EventEmitter<CustomFieldValue>();
  @Output() blurred = new EventEmitter<void>();

  get text(): string {
    return this.value === null || this.value === undefined || Array.isArray(this.value) ? '' : String(this.value);
  }

  get yesNo(): string {
    const v = this.text.toLowerCase();
    return v === 'yes' ? 'true' : v === 'no' ? 'false' : v;
  }

  get list(): string[] {
    return Array.isArray(this.value) ? this.value : [];
  }

  get sensitive(): boolean {
    return isSensitive(this.def);
  }

  get inputType(): string {
    switch (this.def.type) {
      case 'NUMBER':
      case 'DECIMAL':
        return 'number';
      case 'DATE':
        return 'date';
      case 'EMAIL':
        return 'email';
      case 'PHONE':
        return 'tel';
      default:
        return 'text';
    }
  }

  get inputMode(): string | null {
    if (isGovernmentId(this.def.type) || this.def.type === 'NUMBER') return 'numeric';
    if (this.def.type === 'DECIMAL') return 'decimal';
    return null;
  }

  get maxLength(): number | null {
    switch (this.def.type) {
      case 'AADHAAR':
      case 'APAAR':
        return 14;
      case 'PEN':
        return 13;
      case 'SAMAGRA_ID':
        return 11;
      case 'TEXT':
        return this.def.maxLength ?? 255;
      default:
        return null;
    }
  }

  set(next: CustomFieldValue): void {
    this.valueChange.emit(next);
  }

  toggle(option: string): void {
    const current = this.list;
    this.set(current.includes(option) ? current.filter((o) => o !== option) : [...current, option]);
  }
}
