import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  TRANSPORT_WORKSPACE_MODULE_LABEL,
  TRANSPORT_WORKSPACE_MODULE_PATH,
  buildTransportWorkspaceSlots,
} from './transport-workspace.slots';

/**
 * Transport Module Workspace host (PRE-HR+ Trn).
 * Applies the same FEATURE_TRANSPORT gate as the Transport nav catalog.
 */
@Component({
  selector: 'sf-transport-workspace',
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
export class TransportWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(TRANSPORT_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(TRANSPORT_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildTransportWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
    });
  });
}
