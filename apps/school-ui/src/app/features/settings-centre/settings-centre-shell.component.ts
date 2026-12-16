import { Component, HostListener, OnInit, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SfCrumb } from '../../shared/ui/layout-primitives.component';
import { SfBadgeComponent } from '../../shared/ui/layout-primitives.component';
import { SfDrawerComponent } from '../../shared/ui/panel-primitives.component';
import { SfIconComponent } from '../../shared/ui/icon.component';
import {
  SettingsDisclosureComponent,
  SettingsEmptyStateComponent,
  SettingsErrorStateComponent,
  SettingsFieldComponent,
  SettingsInputComponent,
  SettingsListInputComponent,
  SettingsLoadingStateComponent,
  SettingsPageHeaderComponent,
  SettingsSaveBarComponent,
  SettingsScopeSelectorComponent,
  SettingsSectionComponent,
  SettingsSelectComponent,
  SettingsToggleComponent,
  controlKind,
  defaultHint,
  optionsWithStored,
} from '../../shared/settings';
import { AutoNumberingPanelComponent } from './auto-numbering-panel.component';
import { GradingBandsPanelComponent } from './grading-bands-panel.component';
import { DocumentVisibilityPanelComponent } from './document-visibility-panel.component';
import { ListTablesPanelComponent } from './list-tables-panel.component';
import { FormLayoutsPanelComponent } from './form-layouts-panel.component';
import { TerminologyLabelsPanelComponent } from './terminology-labels-panel.component';
import { SettingsCentreComponent } from './settings-centre.component';
import { SettingsContextService } from './settings-context.service';
import { categoryScopeSentence } from './settings-category-scope';
import { countChangedFields, countUnsaved } from './settings-dirty';
import { areaForCategory, areaUrl } from './settings-registry';
import { SettingFieldDef } from './settings-form.util';
import { NOT_IN_USE_LABEL, isNotYetInUse, notInUseExplanation } from './field-status';
import { FormsAreaPanelComponent } from './forms-area-panel.component';
import { HasUnsavedChanges, blockUnloadWhenDirty } from './settings-dirty.guard';
import { OriginView, ScopeTierName, TierOption, hasRow, originView, tierLabel, tierOptions } from './scope-tier';
import { categoryUrl } from './settings-categories';
import { SettingsSelectOption } from '../../shared/settings';

/**
 * Standard page shell for a Centre category. It extends the classic component, so loading, editing,
 * validation, saving, history and rollback are the same code; only the markup around them is new.
 */
@Component({
  selector: 'sf-settings-centre-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    SfBadgeComponent,
    SfDrawerComponent,
    SfIconComponent,
    SettingsPageHeaderComponent,
    SettingsScopeSelectorComponent,
    SettingsSectionComponent,
    SettingsFieldComponent,
    SettingsSaveBarComponent,
    SettingsLoadingStateComponent,
    SettingsErrorStateComponent,
    SettingsEmptyStateComponent,
    SettingsToggleComponent,
    FormsAreaPanelComponent,
    SettingsInputComponent,
    SettingsSelectComponent,
    SettingsListInputComponent,
    SettingsDisclosureComponent,
    AutoNumberingPanelComponent,
    GradingBandsPanelComponent,
    DocumentVisibilityPanelComponent,
    ListTablesPanelComponent,
    FormLayoutsPanelComponent,
    TerminologyLabelsPanelComponent,
  ],
  templateUrl: './settings-centre-shell.component.html',
  styleUrls: ['./settings-centre.component.scss', './settings-centre-shell.component.scss'],
})
export class SettingsCentreShellComponent extends SettingsCentreComponent implements OnInit, HasUnsavedChanges {
  protected readonly labels = inject(SettingsContextService);
  protected override readonly tierAware: boolean = true;

  /** The three save levels, with the ones this campus and session cannot use switched off. */
  readonly tierChoices = computed<TierOption[]>(() => tierOptions(Object.values(this.tierRows())[0]));

  readonly unsavedCount = computed(() =>
    countUnsaved(
      this.modules().map((m) => ({
        fields: m.fields,
        stored: this.docs()[m.moduleKey],
        edited: this.edited()[m.moduleKey] ?? {},
      })),
    ),
  );

  readonly trail = computed<SfCrumb[]>(() => {
    const cat = this.selected();
    if (!cat) return [];
    const area = areaForCategory(cat.key);
    return area
      ? [{ label: area.title, link: areaUrl(area.slug) }, { label: cat.title }]
      : [{ label: cat.title }];
  });

  readonly scopeSentence = computed(() => {
    const cat = this.selected();
    return cat ? categoryScopeSentence(cat.key, cat.scope, cat.overview?.scopeLabel ?? 'Applies to') : '';
  });

  readonly disableModes: SettingsSelectOption[] = [
    { value: 'HIDE_NAV_READ_HISTORY', label: 'Hide from nav, keep history readable' },
    { value: 'READ_ONLY', label: 'Read-only (archived session)' },
    { value: 'HARD_BLOCK', label: 'Hard block' },
  ];

  /** Stays open while a module is switched off or its availability has an unsaved change. */
  readonly availabilityOpen = computed(() =>
    this.modules().some((m) => !this.moduleEnabled(m.moduleKey) || this.availabilityChanged(m) > 0),
  );

  setWriteTier(tier: ScopeTierName): void {
    this.writeTier.set(tier);
  }

  originOf(m: { moduleKey: string }): OriginView {
    return originView(this.docs()[m.moduleKey]?.resolvedFrom, this.tierRows()[m.moduleKey]);
  }

  canRemoveOverride(m: { moduleKey: string }): boolean {
    return this.canEdit() && hasRow(this.tierRows()[m.moduleKey], this.writeTier());
  }

  removeLabel(): string {
    return `Remove values for ${tierLabel(this.writeTier()).toLowerCase()}`;
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.dirty(), event);
  }

  /** Leaving is confirmed by the route guard, so these do not ask a second time. */
  override async goTo(key: string): Promise<void> {
    if (key === this.selectedKey()) {
      return;
    }
    this.query.set('');
    void this.router.navigateByUrl(this.keepLayoutQuery(categoryUrl(key)));
  }

  override async openHit(hit: { route: string }): Promise<void> {
    this.query.set('');
    void this.router.navigateByUrl(this.keepLayoutQuery(hit.route));
  }

  override ngOnInit(): void {
    super.ngOnInit();
    this.labels.loadCampusName();
  }

  groupChanged(m: { moduleKey: string }, fields: SettingFieldDef[]): number {
    return countChangedFields(fields, this.docs()[m.moduleKey]?.settings, this.edited()[m.moduleKey] ?? {});
  }

  hint(moduleKey: string, field: SettingFieldDef): string {
    return defaultHint(field.defaultValue, this.value(moduleKey, field));
  }

  fieldId(moduleKey: string, field: SettingFieldDef): string {
    return `${moduleKey}-${field.key}`;
  }

  kind(moduleKey: string, field: SettingFieldDef) {
    return controlKind(field, this.value(moduleKey, field));
  }

  /** Controls made of several inputs are labelled as a group rather than by one `for` id. */
  groupControl(moduleKey: string, field: SettingFieldDef): boolean {
    const k = this.kind(moduleKey, field);
    return k === 'multi-select' || k === 'segmented';
  }

  listChoices(moduleKey: string, field: SettingFieldDef): string[] {
    return optionsWithStored(field.options, this.value(moduleKey, field));
  }

  notInUseLabel(moduleKey: string, field: SettingFieldDef): string {
    return isNotYetInUse(moduleKey, field.key) ? NOT_IN_USE_LABEL : '';
  }

  notInUseHelp(moduleKey: string, field: SettingFieldDef): string {
    return notInUseExplanation(moduleKey, field.key);
  }

  enabledChanged(m: { moduleKey: string }): boolean {
    const edited = this.edited()[m.moduleKey]?.['enabled'];
    return edited !== undefined && edited !== (this.docs()[m.moduleKey]?.settings?.enabled ?? true);
  }

  disableModeChanged(m: { moduleKey: string }): boolean {
    const edited = this.edited()[m.moduleKey]?.['disableMode'];
    return edited !== undefined && edited !== (this.docs()[m.moduleKey]?.disableMode ?? 'HIDE_NAV_READ_HISTORY');
  }

  availabilityChanged(m: { moduleKey: string }): number {
    return (this.enabledChanged(m) ? 1 : 0) + (this.disableModeChanged(m) ? 1 : 0);
  }
}
