import { ChangeDetectionStrategy, Component, HostListener, input, output } from '@angular/core';
import { SfIconComponent } from './icon.component';

/**
 * Centered modal (`variant="modal"`) or right-side panel (`variant="drawer"`).
 * Project body content directly and actions into `[sfFooter]`.
 */
@Component({
  selector: 'sf-modal',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="sf-modal-backdrop" (click)="dismissible() && closed.emit()"></div>
      <section
        class="sf-modal"
        [class.sf-modal--drawer]="variant() === 'drawer'"
        [class.sf-modal--wide]="size() === 'wide'"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
      >
        <header class="sf-modal-head">
          <h2>{{ title() }}</h2>
          @if (dismissible()) {
            <button type="button" class="sf-modal-close" aria-label="Close" (click)="closed.emit()">
              <sf-icon name="close" />
            </button>
          }
        </header>
        <div class="sf-modal-body"><ng-content /></div>
        <footer class="sf-modal-foot"><ng-content select="[sfFooter]" /></footer>
      </section>
    }
  `,
  styles: `
    .sf-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 900;
      background: rgba(15, 23, 42, 0.45);
    }
    .sf-modal {
      position: fixed;
      z-index: 901;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: min(560px, calc(100vw - 2rem));
      max-height: calc(100vh - 2rem);
      display: flex;
      flex-direction: column;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: calc(var(--sf-radius, 8px) + 4px);
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
    }
    .sf-modal--wide {
      width: min(880px, calc(100vw - 2rem));
    }
    .sf-modal--drawer {
      top: 0;
      right: 0;
      left: auto;
      bottom: 0;
      transform: none;
      width: min(480px, 100vw);
      max-height: none;
      border-radius: 0;
    }
    .sf-modal-head {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.9rem 1rem;
      border-bottom: 1px solid var(--sf-border, #dce4df);
    }
    .sf-modal-head h2 {
      flex: 1;
      margin: 0;
      font-size: 1.05rem;
    }
    .sf-modal-close {
      border: 0;
      background: transparent;
      cursor: pointer;
      color: var(--sf-text-muted, #64736a);
      padding: 0.25rem;
    }
    .sf-modal-body {
      padding: 1rem;
      overflow: auto;
      flex: 1;
    }
    .sf-modal-foot {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      padding: 0 1rem 1rem;
    }
    .sf-modal-foot:empty {
      display: none;
    }
  `,
})
export class SfModalComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('');
  readonly variant = input<'modal' | 'drawer'>('modal');
  readonly size = input<'normal' | 'wide'>('normal');
  readonly dismissible = input<boolean>(true);
  readonly closed = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open() && this.dismissible()) {
      this.closed.emit();
    }
  }
}
