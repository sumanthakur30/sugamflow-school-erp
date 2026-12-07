import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  COMMS_WORKSPACE_MODULE_LABEL,
  COMMS_WORKSPACE_MODULE_PATH,
  buildCommsWorkspaceSlots,
} from './comms-workspace.slots';

/**
 * Communication Module Workspace host (PRE-HR+ Comm).
 * Applies the same feature / role gates as the Communication nav catalog.
 */
@Component({
  selector: 'sf-comms-workspace',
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
export class CommsWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);
  private readonly auth = inject(AuthSessionService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(COMMS_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(COMMS_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildCommsWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
      role: this.auth.getRole(),
    });
  });
}
