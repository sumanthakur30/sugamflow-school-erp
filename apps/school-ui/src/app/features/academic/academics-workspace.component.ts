import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import { InstitutionPresetService } from '../../core/institution-preset.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  ACADEMICS_WORKSPACE_MODULE_LABEL,
  ACADEMICS_WORKSPACE_MODULE_PATH,
  buildAcademicsWorkspaceSlots,
} from './academics-workspace.slots';

/**
 * Academics Module Workspace host (PRE-ACAD).
 * Applies the same feature / role / permission gates as the Academics nav catalog.
 * CSR expandable desk remains the List/structure primary — do not re-open CSR D1–D5.
 */
@Component({
  selector: 'sf-academics-workspace',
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
export class AcademicsWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);
  private readonly auth = inject(AuthSessionService);
  private readonly presets = inject(InstitutionPresetService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot when URL alone is ambiguous. */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(ACADEMICS_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(ACADEMICS_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });
  private readonly presetState = toSignal(this.presets.preset$, {
    initialValue: this.presets.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    void this.entitlementsState();
    void this.presetState();
    return buildAcademicsWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
      role: this.auth.getRole(),
      permissions: this.auth.getPermissions(),
      preset: this.presets.current(),
    });
  });
}
