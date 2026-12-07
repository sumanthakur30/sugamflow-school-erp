import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  HOSTEL_WORKSPACE_MODULE_LABEL,
  HOSTEL_WORKSPACE_MODULE_PATH,
  buildHostelWorkspaceSlots,
} from './hostel-workspace.slots';

/**
 * Hostel Module Workspace host (PRE-HR+ Hst).
 * Applies the same FEATURE_HOSTEL gate as the Hostel nav catalog.
 */
@Component({
  selector: 'sf-hostel-workspace',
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
export class HostelWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(HOSTEL_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(HOSTEL_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    return buildHostelWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
    });
  });
}
