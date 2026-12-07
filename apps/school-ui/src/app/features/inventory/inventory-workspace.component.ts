import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  INVENTORY_WORKSPACE_MODULE_LABEL,
  INVENTORY_WORKSPACE_MODULE_PATH,
  buildInventoryWorkspaceSlots,
} from './inventory-workspace.slots';

/**
 * Inventory Module Workspace host (PRE-HR+ Inv).
 * Applies the same FEATURE_INVENTORY / FEATURE_OPS_DEPTH gates as the
 * Inventory & Assets nav catalog (Add-ons remains ungated).
 */
@Component({
  selector: 'sf-inventory-workspace',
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
export class InventoryWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(INVENTORY_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(INVENTORY_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildInventoryWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
    });
  });
}
