import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogRequest, DialogService } from './dialog.service';
import { SfIconComponent } from './icon.component';

/** Renders confirm / prompt / alert dialogs and toasts queued on DialogService. */
@Component({
  // `sf-confirm-dialog` / `sf-toast` are Slice 1 plan aliases for the same host.
  selector: 'sf-dialog-host, sf-confirm-dialog, sf-toast',
  standalone: true,
  imports: [FormsModule, SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (active(); as dialog) {
      <div class="sf-dialog-backdrop" (click)="cancel(dialog)"></div>
      <div
        class="sf-dialog"
        [class.sf-dialog--danger]="dialog.tone === 'danger'"
        role="alertdialog"
        aria-modal="true"
        [attr.aria-labelledby]="'sf-dialog-title-' + dialog.id"
        [attr.aria-describedby]="dialog.message ? 'sf-dialog-msg-' + dialog.id : null"
        #panel
        tabindex="-1"
      >
        <h2 class="sf-dialog-title" [id]="'sf-dialog-title-' + dialog.id">{{ dialog.title }}</h2>
        @if (dialog.message) {
          <p class="sf-dialog-message" [id]="'sf-dialog-msg-' + dialog.id">{{ dialog.message }}</p>
        }
        @if (dialog.kind === 'prompt') {
          <input
            #promptInput
            class="sf-dialog-input"
            type="text"
            [(ngModel)]="dialog.value"
            [placeholder]="dialog.placeholder"
            [attr.aria-label]="dialog.title"
            (keydown.enter)="confirm(dialog)"
          />
        }
        <div class="sf-dialog-actions">
          @if (dialog.kind !== 'alert') {
            <button type="button" class="secondary" (click)="cancel(dialog)">{{ dialog.cancelLabel }}</button>
          }
          <button
            #confirmBtn
            type="button"
            [class.danger]="dialog.tone === 'danger'"
            [disabled]="dialog.kind === 'prompt' && dialog.required && !dialog.value.trim()"
            (click)="confirm(dialog)"
          >
            {{ dialog.confirmLabel }}
          </button>
        </div>
      </div>
    }
    <div class="sf-toast-stack" aria-live="polite" aria-atomic="false">
      @for (toast of dialogs.toasts(); track toast.id) {
        <div class="sf-toast" [class]="'sf-toast sf-toast--' + toast.tone" role="status">
          <sf-icon
            [name]="toast.tone === 'success' ? 'check' : toast.tone === 'info' ? 'info' : 'alert'"
            [size]="16"
          />
          <span>{{ toast.message }}</span>
          <button type="button" class="sf-toast-close" aria-label="Dismiss" (click)="dialogs.dismissToast(toast.id)">
            <sf-icon name="close" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .sf-dialog-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(15, 23, 42, 0.45);
    }
    .sf-dialog {
      position: fixed;
      z-index: 1001;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: min(440px, calc(100vw - 2rem));
      padding: 1.25rem 1.25rem 1rem;
      background: var(--sf-panel, #fff);
      color: var(--sf-text, #26352e);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: calc(var(--sf-radius, 8px) + 4px);
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
      outline: none;
    }
    .sf-dialog--danger {
      border-top: 4px solid var(--sf-error, #991b1b);
    }
    .sf-dialog-title {
      margin: 0 0 0.5rem;
      font-size: 1.05rem;
      font-weight: 700;
    }
    .sf-dialog-message {
      margin: 0 0 1rem;
      color: var(--sf-text-muted, #64736a);
      line-height: 1.45;
      white-space: pre-line;
    }
    .sf-dialog-input {
      width: 100%;
      margin: 0 0 1rem;
      padding: 0.55rem 0.7rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
    }
    .sf-dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
    }
    .sf-dialog-actions button {
      min-height: 2.25rem;
      padding: 0.45rem 1rem;
      border-radius: var(--sf-radius, 8px);
      border: 1px solid var(--sf-button, #176b45);
      background: var(--sf-button, #176b45);
      color: var(--sf-on-button, #fff);
      font-weight: 600;
      cursor: pointer;
    }
    .sf-dialog-actions button.secondary {
      background: var(--sf-panel, #fff);
      color: var(--sf-text, #26352e);
      border-color: var(--sf-border, #dce4df);
    }
    .sf-dialog-actions button.danger {
      background: var(--sf-error, #991b1b);
      border-color: var(--sf-error, #991b1b);
    }
    .sf-dialog-actions button:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .sf-toast-stack {
      position: fixed;
      z-index: 1100;
      right: 1rem;
      bottom: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      max-width: min(380px, calc(100vw - 2rem));
      pointer-events: none;
    }
    .sf-toast {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.65rem 0.75rem;
      border-radius: var(--sf-radius, 8px);
      background: #1f2937;
      color: #fff;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.25);
      font-size: 0.88rem;
      pointer-events: auto;
    }
    .sf-toast span {
      flex: 1;
      line-height: 1.35;
    }
    .sf-toast--success {
      background: var(--sf-success, #166534);
    }
    .sf-toast--error {
      background: var(--sf-error, #991b1b);
    }
    .sf-toast--warning {
      background: var(--sf-warning, #92400e);
    }
    .sf-toast-close {
      border: 0;
      background: transparent;
      color: inherit;
      padding: 0;
      cursor: pointer;
      opacity: 0.8;
    }
  `,
})
export class SfDialogHostComponent {
  readonly dialogs = inject(DialogService);
  readonly active = computed(() => this.dialogs.dialogs()[0] ?? null);
  private readonly promptInput = viewChild<ElementRef<HTMLInputElement>>('promptInput');
  private readonly confirmBtn = viewChild<ElementRef<HTMLButtonElement>>('confirmBtn');
  private returnFocus: HTMLElement | null = null;

  constructor() {
    effect(() => {
      const dialog = this.active();
      if (!dialog) {
        this.returnFocus?.focus?.();
        this.returnFocus = null;
        return;
      }
      if (!this.returnFocus && document.activeElement instanceof HTMLElement) {
        this.returnFocus = document.activeElement;
      }
      const input = this.promptInput();
      const button = this.confirmBtn();
      setTimeout(() => (input ?? button)?.nativeElement.focus());
    });
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    const dialog = this.active();
    if (dialog) {
      event.stopImmediatePropagation();
      this.cancel(dialog);
    }
  }

  confirm(dialog: DialogRequest): void {
    if (dialog.kind === 'prompt' && dialog.required && !dialog.value.trim()) {
      return;
    }
    this.dialogs.settle(dialog, true, dialog.value);
  }

  cancel(dialog: DialogRequest): void {
    this.dialogs.settle(dialog, false);
  }
}
