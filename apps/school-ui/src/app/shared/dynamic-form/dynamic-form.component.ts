import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ConditionalVisibilityRule,
  DynamicAnswers,
  DynamicFormDefinition,
  DynamicFormField,
  DynamicFormSection,
  DynamicFormValue,
} from './dynamic-form.models';
import { mergeAnswers } from './dynamic-form-answers';
import { flattenFields, validateAnswers } from './dynamic-form-validators';
import {
  formVisibilityRules,
  visibleFieldsInSection,
  visibleSections as computeVisibleSections,
} from './dynamic-form-visibility';
import { DynamicFieldComponent } from './dynamic-field.component';

/**
 * Shared form host (AM-1 + AM-3).
 * Honors layoutMode SINGLE | TABS | WIZARD_STEPS and client-side show-when rules.
 * Admission / Public swap onto this component in AM-4.
 */
@Component({
  selector: 'sf-dynamic-form',
  standalone: true,
  imports: [CommonModule, DynamicFieldComponent],
  template: `
    <div
      class="df-form"
      [attr.data-form-key]="definition?.formKey || null"
      [attr.data-layout]="layoutMode"
    >
      @if (isTabs && visibleSections.length > 1) {
        <div class="df-tabs" role="tablist">
          @for (section of visibleSections; track sectionTrack(section, $index); let i = $index) {
            <button
              type="button"
              role="tab"
              class="df-tab"
              [class.active]="i === activeSection"
              [attr.aria-selected]="i === activeSection"
              (click)="goToSection(i)"
            >
              {{ section.title || 'Section ' + (i + 1) }}
            </button>
          }
        </div>
      }

      @if (isWizard && visibleSections.length > 1) {
        <div class="df-wizard-progress" aria-live="polite">
          <span class="df-wizard-step-label">
            Step {{ activeSection + 1 }} of {{ visibleSections.length }}
            @if (activeSectionTitle) {
              — {{ activeSectionTitle }}
            }
          </span>
          <div class="df-wizard-dots" role="list">
            @for (section of visibleSections; track sectionTrack(section, $index); let i = $index) {
              <button
                type="button"
                class="df-wizard-dot"
                role="listitem"
                [class.active]="i === activeSection"
                [class.done]="i < activeSection"
                [attr.aria-label]="'Go to step ' + (i + 1)"
                (click)="goToSection(i)"
              ></button>
            }
          </div>
        </div>
      }

      @for (section of visibleSections; track sectionTrack(section, $index); let i = $index) {
        @if (shouldRenderSection(i)) {
          <section class="df-section" [attr.data-section-index]="i">
            @if (section.title && (isSingle || visibleSections.length <= 1 || isWizard)) {
              <h3 class="df-section-title">{{ section.title }}</h3>
            }
            <div class="df-grid">
              @for (field of fieldsFor(section); track field.key) {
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

      @if (isWizard && visibleSections.length > 1) {
        <div class="df-wizard-nav">
          <button
            type="button"
            class="df-nav-btn"
            [disabled]="activeSection <= 0 || disabled"
            (click)="previousStep()"
          >
            Back
          </button>
          <button
            type="button"
            class="df-nav-btn primary"
            [disabled]="activeSection >= visibleSections.length - 1 || disabled"
            (click)="nextStep()"
          >
            Next
          </button>
        </div>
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
      .df-wizard-progress {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .df-wizard-step-label {
        font-size: 0.92rem;
        font-weight: 600;
        color: #344054;
      }
      .df-wizard-dots {
        display: flex;
        gap: 0.4rem;
      }
      .df-wizard-dot {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 999px;
        border: none;
        padding: 0;
        background: #d0d5dd;
        cursor: pointer;
      }
      .df-wizard-dot.active {
        background: #1570ef;
      }
      .df-wizard-dot.done {
        background: #98a2b3;
      }
      .df-wizard-nav {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
      }
      .df-nav-btn {
        border: 1px solid #d0d5dd;
        background: #fff;
        border-radius: 6px;
        padding: 0.45rem 0.95rem;
        cursor: pointer;
      }
      .df-nav-btn.primary {
        border-color: #1570ef;
        color: #1570ef;
      }
      .df-nav-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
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
  /**
   * Phase 7 — restore last-active section by id (section.id). Applied when definition /
   * preferredSectionId changes; ignored when the id is missing or hidden.
   */
  @Input() preferredSectionId: string | null = null;
  @Output() answersChange = new EventEmitter<DynamicAnswers>();
  @Output() errorsChange = new EventEmitter<Record<string, string>>();
  @Output() activeSectionChange = new EventEmitter<number>();

  errors: Record<string, string> = {};
  activeSection = 0;
  private cachedRules: ConditionalVisibilityRule[] = [];
  private lastAppliedPreferred: string | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['definition']) {
      this.cachedRules = formVisibilityRules(this.definition);
      if (this.definition && !Object.keys(this.answers || {}).length) {
        this.answers = mergeAnswers(this.allFields, this.answers);
      }
      this.lastAppliedPreferred = null;
    }
    this.applyPreferredSection();
    this.clampActiveSection();
  }

  private applyPreferredSection(): void {
    const preferred = this.preferredSectionId?.trim() || '';
    if (!preferred || preferred === this.lastAppliedPreferred) return;
    const idx = this.visibleSections.findIndex(
      (s) => (s.id || '').trim() === preferred || (s.title || '').trim() === preferred,
    );
    if (idx < 0) return;
    this.lastAppliedPreferred = preferred;
    if (this.activeSection !== idx) {
      this.activeSection = idx;
      this.activeSectionChange.emit(this.activeSection);
    }
  }

  get layoutMode(): string {
    return String(this.definition?.layoutMode || 'SINGLE').toUpperCase().replace(/-/g, '_');
  }

  get isSingle(): boolean {
    return this.layoutMode === 'SINGLE' || (!this.isTabs && !this.isWizard);
  }

  get isTabs(): boolean {
    return this.layoutMode === 'TABS';
  }

  get isWizard(): boolean {
    return this.layoutMode === 'WIZARD_STEPS';
  }

  get visibleSections(): DynamicFormSection[] {
    return computeVisibleSections(this.definition?.sections, this.answers, this.cachedRules);
  }

  get activeSectionTitle(): string {
    const section = this.visibleSections[this.activeSection];
    return section?.title ? String(section.title) : '';
  }

  get allFields(): DynamicFormField[] {
    return flattenFields(this.definition?.sections);
  }

  fieldsFor(section: DynamicFormSection): DynamicFormField[] {
    return visibleFieldsInSection(section, this.answers, this.cachedRules);
  }

  shouldRenderSection(index: number): boolean {
    if (this.visibleSections.length <= 1) return true;
    if (this.isSingle) return true;
    return index === this.activeSection;
  }

  sectionTrack(section: DynamicFormSection, index: number): string {
    return section.id || section.title || String(index);
  }

  goToSection(index: number): void {
    if (index < 0 || index >= this.visibleSections.length) return;
    this.activeSection = index;
    this.activeSectionChange.emit(this.activeSection);
  }

  previousStep(): void {
    this.goToSection(this.activeSection - 1);
  }

  nextStep(): void {
    this.goToSection(this.activeSection + 1);
  }

  onFieldChange(key: string, value: DynamicFormValue): void {
    this.answers = { ...this.answers, [key]: value };
    this.answersChange.emit(this.answers);
    this.clampActiveSection();
    if (this.validateOnChange) {
      this.runValidation();
    } else if (this.errors[key]) {
      const next = { ...this.errors };
      delete next[key];
      this.errors = next;
      this.errorsChange.emit(this.errors);
    }
  }

  /** Hosts call this before submit. Skips disabled + conditionally hidden fields. */
  runValidation(): boolean {
    this.errors = validateAnswers(this.allFields, this.answers, {
      formRules: this.cachedRules,
      respectVisibility: true,
    });
    this.errorsChange.emit(this.errors);
    return Object.keys(this.errors).length === 0;
  }

  /**
   * Hosts apply errors collected outside the current definition (full-form save,
   * host-owned mandatory rules). Does not emit, so the host bag stays intact.
   */
  showErrors(errors: Record<string, string>): void {
    this.errors = { ...(errors || {}) };
  }

  /** True when the active wizard step is the last visible section (or layout is not wizard). */
  isOnLastStep(): boolean {
    if (!this.isWizard || this.visibleSections.length <= 1) return true;
    return this.activeSection >= this.visibleSections.length - 1;
  }

  private clampActiveSection(): void {
    const count = this.visibleSections.length;
    if (count === 0) {
      this.activeSection = 0;
      return;
    }
    if (this.activeSection >= count) {
      this.activeSection = count - 1;
      this.activeSectionChange.emit(this.activeSection);
    }
  }
}
