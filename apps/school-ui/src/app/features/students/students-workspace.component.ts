import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthSessionService } from '../../core/auth-session.service';
import { EntitlementsService } from '../../core/entitlements.service';
import {
  ModuleWorkspaceSlotDef,
  SfModuleWorkspaceComponent,
} from '../../shared/module-workspace';
import {
  STUDENTS_WORKSPACE_MODULE_LABEL,
  STUDENTS_WORKSPACE_MODULE_PATH,
  buildStudentsWorkspaceSlots,
} from './students-workspace.slots';

/**
 * Students Module Workspace host (PRE-STU).
 * Applies the same feature / role gates as the Students nav catalog.
 */
@Component({
  selector: 'sf-students-workspace',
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
export class StudentsWorkspaceComponent {
  private readonly entitlements = inject(EntitlementsService);
  private readonly auth = inject(AuthSessionService);

  /** Optional in-page heading; shell already shows Module › Slot crumbs. */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Force slot (e.g. directory `?slot=overview`). */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly moduleLabel = input(STUDENTS_WORKSPACE_MODULE_LABEL);
  readonly modulePath = input(STUDENTS_WORKSPACE_MODULE_PATH);

  private readonly entitlementsState = toSignal(this.entitlements.entitlements$, {
    initialValue: this.entitlements.current(),
  });

  readonly slotDefs = computed<ModuleWorkspaceSlotDef[]>(() => {
    // Touch entitlements so slot strip refreshes when flags load.
    void this.entitlementsState();
    return buildStudentsWorkspaceSlots({
      isEnabled: (feature) => this.entitlements.isEnabled(feature),
      role: this.auth.getRole(),
    });
  });
}
