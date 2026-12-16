import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { environment } from '../../environments/environment';
import { SettingsCentreComponent } from './settings-centre.component';
import { SettingsCentreShellComponent } from './settings-centre-shell.component';
import { HasUnsavedChanges } from './settings-dirty.guard';
import { useNewSettingsLanding } from './settings-rollout';

/**
 * Route component for `/admin/settings/:category`. Shows the standard page shell or, when
 * `?legacy=1` is set or the rollout constant is off, the classic page exactly as before.
 */
@Component({
  selector: 'sf-settings-category-host',
  standalone: true,
  imports: [SettingsCentreComponent, SettingsCentreShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (useShell()) {
      <sf-settings-centre-shell />
    } @else {
      <sf-settings-centre />
    }
  `,
})
export class SettingsCategoryHostComponent implements HasUnsavedChanges {
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly shell = viewChild(SettingsCentreShellComponent);
  protected readonly useShell = computed(() => useNewSettingsLanding(environment.settingsCentreV2, this.query()));

  /** Only the shell is guarded by the route. The classic page keeps its own in-page confirm. */
  hasUnsavedChanges(): boolean {
    return this.shell()?.hasUnsavedChanges() ?? false;
  }
}
