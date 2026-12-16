import { Component, OnInit, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SfCrumb } from '../../shared/ui/layout-primitives.component';
import { SfBadgeComponent } from '../../shared/ui/layout-primitives.component';
import { SfDrawerComponent } from '../../shared/ui/panel-primitives.component';
import { SfIconComponent } from '../../shared/ui/icon.component';
import {
  SettingsEmptyStateComponent,
  SettingsErrorStateComponent,
  SettingsFieldComponent,
  SettingsLoadingStateComponent,
  SettingsPageHeaderComponent,
  SettingsSaveBarComponent,
  SettingsScopeSelectorComponent,
  SettingsSectionComponent,
  defaultHint,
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
export class SettingsCentreShellComponent extends SettingsCentreComponent implements OnInit {
  protected readonly labels = inject(SettingsContextService);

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
