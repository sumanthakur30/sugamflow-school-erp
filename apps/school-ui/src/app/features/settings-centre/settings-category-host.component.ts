import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { environment } from '../../environments/environment';
import { SettingsCentreComponent } from './settings-centre.component';
import { SettingsCentreShellComponent } from './settings-centre-shell.component';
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
export class SettingsCategoryHostComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly useShell = computed(() => useNewSettingsLanding(environment.settingsCentreV2, this.query()));
}
