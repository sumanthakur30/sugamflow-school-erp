import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SfErrorBannerComponent } from '../ui/error-banner.component';
import { SfEmptyStateComponent, SfSkeletonComponent } from '../ui/layout-primitives.component';

/** Placeholder rows while a settings page loads. Announced to assistive tech as busy. */
@Component({
  selector: 'sf-settings-loading-state',
  standalone: true,
  imports: [SfSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status" aria-busy="true" [attr.aria-label]="label()">
      <sf-skeleton [rows]="rows()" height="1.1rem" />
    </div>
  `,
})
export class SettingsLoadingStateComponent {
  readonly rows = input<number>(6);
  readonly label = input<string>('Loading settings');
}

/** Error banner for loading or saving a settings page. Shows the server's own message. */
@Component({
  selector: 'sf-settings-error-state',
  standalone: true,
  imports: [SfErrorBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (message()) {
      <sf-error-banner [message]="message()" [correlationId]="correlationId()" />
    }
  `,
})
export class SettingsErrorStateComponent {
  readonly message = input<string>('');
  readonly correlationId = input<string>('');
}

/** Nothing to configure here. Optional action links go in the projected content. */
@Component({
  selector: 'sf-settings-empty-state',
  standalone: true,
  imports: [SfEmptyStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-empty-state [title]="title()" [message]="message()" [icon]="icon()"><ng-content /></sf-empty-state>
  `,
})
export class SettingsEmptyStateComponent {
  readonly title = input.required<string>();
  readonly message = input<string>('');
  readonly icon = input<string>('settings');
}
