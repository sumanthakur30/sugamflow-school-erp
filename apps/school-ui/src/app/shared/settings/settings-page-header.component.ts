import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SfCrumb, SfPageHeaderComponent } from '../ui/layout-primitives.component';

export const SETTINGS_HOME_ROUTE = '/admin/settings';

/**
 * Header for every Settings Centre page: the shared page header with the Settings Centre root
 * crumb already in place. Later slices add the History and Help slots here.
 */
@Component({
  selector: 'sf-settings-page-header',
  standalone: true,
  imports: [SfPageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-page-header [title]="title()" [subtitle]="subtitle()" [breadcrumbs]="crumbs()">
      <ng-content />
    </sf-page-header>
  `,
})
export class SettingsPageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  /** Crumbs after "Settings Centre". The last one is the current page and has no link. */
  readonly trail = input<SfCrumb[]>([]);
  /** Set on the landing page itself, where "Settings Centre" is the page and not a crumb. */
  readonly root = input<boolean>(false);

  readonly crumbs = computed<SfCrumb[]>(() =>
    this.root() ? [] : [{ label: 'Settings Centre', link: SETTINGS_HOME_ROUTE }, ...this.trail()],
  );
}
