import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { computed } from '@angular/core';
import { environment } from '../../environments/environment';
import { SettingsHubComponent } from '../settings-hub/settings-hub.component';
import { SettingsLandingComponent } from './settings-landing.component';
import { useNewSettingsLanding } from './settings-rollout';

/**
 * Route component for `/admin/settings`. Shows the new landing page or, when `?legacy=1` is set or
 * the rollout constant is off, the classic hub exactly as before.
 */
@Component({
  selector: 'sf-settings-home',
  standalone: true,
  imports: [RouterLink, SettingsHubComponent, SettingsLandingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .classic-bar {
      margin: 0 0 var(--sf-space-3, 0.75rem);
      padding: 0.5rem 0.8rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      background: var(--sf-panel, #fff);
      color: var(--sf-text-muted, #64736a);
      font-size: 0.9rem;
    }
    .classic-bar a {
      color: var(--sf-primary, #176b45);
      font-weight: 600;
    }
  `,
  template: `
    @if (useNew()) {
      <sf-settings-landing />
    } @else {
      <p class="classic-bar" role="note">
        You are viewing the classic settings page.
        <a routerLink="/admin/settings" [queryParams]="{ legacy: null, v2: 1 }">Open the new Settings Centre</a>
      </p>
      <sf-settings-hub />
    }
  `,
})
export class SettingsHomeComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly useNew = computed(() => useNewSettingsLanding(environment.settingsCentreV2, this.query()));
}
