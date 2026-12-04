import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SfModalComponent } from './modal.component';
import { SfIconComponent } from './icon.component';

/** Right-side panel for detail/edit forms. Same API as `sf-modal`. */
@Component({
  selector: 'sf-drawer',
  standalone: true,
  imports: [SfModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-modal variant="drawer" [open]="open()" [title]="title()" [dismissible]="dismissible()" (closed)="closed.emit()">
      <ng-content />
      <ng-container ngProjectAs="[sfFooter]"><ng-content select="[sfFooter]" /></ng-container>
    </sf-modal>
  `,
})
export class SfDrawerComponent {
  readonly open = input<boolean>(false);
  readonly title = input<string>('');
  readonly dismissible = input<boolean>(true);
  readonly closed = output<void>();
}

/** Row of filter controls (projected) with an optional active count and Clear button. */
@Component({
  selector: 'sf-filter-bar',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sf-filter-bar" role="search">
      <ng-content />
      @if (activeCount() > 0) {
        <button type="button" class="sf-filter-clear" (click)="cleared.emit()">
          <sf-icon name="close" [size]="14" />
          Clear {{ activeCount() }} filter{{ activeCount() === 1 ? '' : 's' }}
        </button>
      }
    </div>
  `,
  styles: `
    .sf-filter-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 0.5rem 0.75rem;
      padding: 0.65rem 0.75rem;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
    }
    .sf-filter-clear {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      margin-left: auto;
      border: 0;
      background: transparent;
      color: var(--sf-primary, #176b45);
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class SfFilterBarComponent {
  readonly activeCount = input<number>(0);
  readonly cleared = output<void>();
}

export interface SfWizardStep {
  id: string;
  label: string;
}

/** Step header + Back/Next footer. The host renders the current step's body and validates before advancing. */
@Component({
  selector: 'sf-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="sf-wizard-steps">
      @for (step of steps(); track step.id; let i = $index) {
        <li [class.done]="i < current()" [class.current]="i === current()" [attr.aria-current]="i === current() ? 'step' : null">
          <span class="num">{{ i + 1 }}</span>
          {{ step.label }}
        </li>
      }
    </ol>
    <div class="sf-wizard-body"><ng-content /></div>
    <div class="sf-wizard-foot">
      <button type="button" class="secondary" [disabled]="current() === 0 || busy()" (click)="back.emit()">Back</button>
      <button type="button" [disabled]="!canAdvance() || busy()" (click)="next.emit()">
        {{ current() >= steps().length - 1 ? finishLabel() : 'Next' }}
      </button>
    </div>
  `,
  styles: `
    .sf-wizard-steps {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      margin: 0 0 1rem;
      padding: 0;
      list-style: none;
      color: var(--sf-text-muted, #64736a);
      font-size: 0.85rem;
    }
    li {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.4rem;
      height: 1.4rem;
      border-radius: 999px;
      border: 1px solid currentColor;
      font-size: 0.75rem;
      font-weight: 700;
    }
    li.current {
      color: var(--sf-primary, #176b45);
      font-weight: 700;
    }
    li.done .num {
      background: var(--sf-primary, #176b45);
      border-color: var(--sf-primary, #176b45);
      color: #fff;
    }
    .sf-wizard-foot {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 1rem;
    }
  `,
})
export class SfWizardComponent {
  readonly steps = input<SfWizardStep[]>([]);
  readonly current = input<number>(0);
  readonly canAdvance = input<boolean>(true);
  readonly busy = input<boolean>(false);
  readonly finishLabel = input<string>('Finish');
  readonly back = output<void>();
  readonly next = output<void>();
}
