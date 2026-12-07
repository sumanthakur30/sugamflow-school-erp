import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  CERTIFICATES_WORKSPACE_MODULE_LABEL,
  CERTIFICATES_WORKSPACE_MODULE_PATH,
  buildCertificatesWorkspaceSlots,
} from './certificates-workspace.slots';

/**
 * Certificates Module Workspace host (PRE-HR+ Crt).
 * Applies the same FEATURE_REPORT_BUILDER + campus-admin gates as the
 * Certificates nav catalog.
 */
@Component({
  selector: 'sf-certificates-workspace',
  standalone: true,
  imports: [SfModuleWorkspaceComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sf-module-workspace
      [moduleLabel]="moduleLabel()"
      [modulePath]="modulePath()"
      [title]="title()"
      [subtitle]="subtitle()"
      [slotDefs]="slotDefs()"
      [activeSlotHint]="activeSlotHint()"
    >
      <ng-content />
    </sf-module-workspace>
  `,
})
export class CertificatesWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);
  private readonly auth = inject(AuthSessionService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(CERTIFICATES_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(CERTIFICATES_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildCertificatesWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
      role: this.auth.getRole(),
    });
  });
}
