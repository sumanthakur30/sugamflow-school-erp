import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DynamicAnswers,
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  DynamicFormValue,
  fieldIsEnabled,
} from './dynamic-form.models';
import { mergeAnswers } from './dynamic-form-answers';
import { flattenFields, validateAnswers } from './dynamic-form-validators';
import { DynamicFieldComponent } from './dynamic-field.component';

/**
 * Shared form host. Layout modes beyond flat/sections tabs are expanded in AM-3;
 * Admission / Public swap onto this component in AM-4.
 */
@Component({
  selector: 'sf-dynamic-form',
  standalone: true,
  imports: [CommonModule, DynamicFieldComponent],
  template: `
    <div class="df-form" [attr.data-form-key]="definition?.formKey || null">
      @if (visibleSections.length > 1 && layoutMode !== 'SINGLE') {
        <div class="df-tabs" role="tablist">
          @for (section of visibleSections; track sectionTrack(section, $index); let i = $index) {
            <button
              type="button"
              role="tab"
              class="df-tab"
              [class.active]="i === activeSection"
              [attr.aria-selected]="i === activeSection"
              (click)="activeSection = i"
            >
              {{ section.title || 'Section ' + (i + 1) }}
            </button>
          }
        </div>
      }

      @for (section of visibleSections; track sectionTrack(section, $index); let i = $index) {
        @if (layoutMode === 'SINGLE' || i === activeSection || visibleSections.length <= 1) {
          <section class="df-section">
            @if (section.title && (layoutMode === 'SINGLE' || visibleSections.length <= 1)) {
              <h3 class="df-section-title">{{ section.title }}</h3>
            }
            <div class="df-grid">
              @for (field of enabledFields(section); track field.key) {
                <sf-dynamic-field
                  [field]="field"
                  [value]="answers[field.key]"
                  [error]="errors[field.key] || ''"
                  [disabled]="disabled"
                  (valueChange)="onFieldChange(field.key, $event)"
                />
              }
            </div>
          </section>
        }
      }
    </div>
  `,
  styles: [
    `
      .df-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .df-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
      }
      .df-tab {
        border: 1px solid #d0d5dd;
        background: #fff;
        border-radius: 6px;
        padding: 0.35rem 0.75rem;
        cursor: pointer;
      }
      .df-tab.active {
        border-color: #1570ef;
        color: #1570ef;
      }
      .df-section-title {
        margin: 0 0 0.75rem;
        font-size: 1rem;
      }
      .df-grid {
        display: grid;
        gap: 0.85rem;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      }
    `,
  ],
})
export class DynamicFormComponent implements OnChanges {
  @Input() definition: DynamicFormDefinition | null = null;
  @Input() answers: DynamicAnswers = {};
  @Input() disabled = false;
  /** When true, re-validate on every change and emit errors. */
  @Input() validateOnChange = false;
  @Output() answersChange = new EventEmitter<DynamicAnswers>();
  @Output() errorsChange = new EventEmitter<Record<string, string>>();

  errors: Record<string, string> = {};
  activeSection = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['definition'] && this.definition && !Object.keys(this.answers || {}).length) {
      this.answers = mergeAnswers(this.allFields, this.answers);
    }
    if (this.activeSection >= this.visibleSections.length) {
      this.activeSection = 0;
    }
  }

  get layoutMode(): string {
    return String(this.definition?.layoutMode || 'SINGLE').toUpperCase();
  }

  get visibleSections(): DynamicFormSection[] {
    const sections = this.definition?.sections ?? [];
    return sections.filter((s) => this.enabledFields(s).length > 0);
  }

  get allFields(): DynamicFormField[] {
    return flattenFields(this.definition?.sections);
  }

  enabledFields(section: DynamicFormSection): DynamicFormField[] {
    return (section.fields ?? []).filter((f) => f?.key && fieldIsEnabled(f));
  }

  sectionTrack(section: DynamicFormSection, index: number): string {
    return section.id || section.title || String(index);
  }

  onFieldChange(key: string, value: DynamicFormValue): void {
    this.answers = { ...this.answers, [key]: value };
    this.answersChange.emit(this.answers);
    if (this.validateOnChange) {
      this.runValidation();
    } else if (this.errors[key]) {
      const next = { ...this.errors };
      delete next[key];
      this.errors = next;
      this.errorsChange.emit(this.errors);
    }
  }

  /** Hosts call this before submit. */
  runValidation(): boolean {
    this.errors = validateAnswers(this.allFields, this.answers);
    this.errorsChange.emit(this.errors);
    return Object.keys(this.errors).length === 0;
  }
}
