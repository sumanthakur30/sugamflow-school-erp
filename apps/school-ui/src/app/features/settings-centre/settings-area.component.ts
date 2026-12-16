import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { SfEmptyStateComponent, SfSkeletonComponent } from '../../shared/ui/layout-primitives.component';
import {
  SettingsCategoryCardComponent,
  SettingsContextBarComponent,
  SettingsPageHeaderComponent,
} from '../../shared/settings';
import { relatedPages, visiblePages } from './settings-access';
import { SettingsContextService } from './settings-context.service';
import { findArea, scopeLabel } from './settings-registry';

/** `/admin/settings/areas/:area`: the pages of one area, each linking to its existing screen. */
@Component({
  selector: 'sf-settings-area',
  standalone: true,
  imports: [
    RouterLink,
    SfEmptyStateComponent,
    SfSkeletonComponent,
    SettingsPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsCategoryCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './settings-area.component.scss',
  template: `
    @if (area(); as a) {
      <section class="area">
        <sf-settings-page-header
          [title]="a.title"
          [subtitle]="a.description"
          [trail]="[{ label: a.title }]"
        />
        <sf-settings-context-bar
          [organisation]="ctx.organisationName()"
          [campus]="ctx.campusLabel()"
          [session]="ctx.sessionLabel()"
        />
        @if (a.advanced) {
          <p class="note" role="note">
            These are technical controls. Changes here bypass the guided pages, so use them only when
            support asks you to.
          </p>
        }

        @if (ctx.loading()) {
          <sf-skeleton [rows]="4" height="3.5rem" />
        } @else if (!pages().length) {
          <sf-empty-state
            title="Nothing to show here"
            message="No pages in this area are available for your role and plan."
          >
            <a routerLink="/admin/settings">Back to Settings Centre</a>
          </sf-empty-state>
        } @else {
          <div class="grid">
            @for (p of pages(); track p.id) {
              <sf-settings-category-card
                [title]="p.title"
                [description]="p.description"
                [route]="p.route"
                [scope]="p.scope"
                [attention]="p.attention"
              />
            }
          </div>
        }

        @if (related().length) {
          <h2>Also useful here</h2>
          <div class="grid">
            @for (p of related(); track p.id) {
              <sf-settings-category-card [title]="p.title" [description]="p.description" [route]="p.route" [scope]="p.scope" />
            }
          </div>
        }
        <p class="back"><a routerLink="/admin/settings">All settings</a></p>
      </section>
    }
  `,
})
export class SettingsAreaComponent implements OnInit {
  protected readonly ctx = inject(SettingsContextService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('area') ?? '')), { initialValue: '' });
  protected readonly area = computed(() => findArea(this.slug()));

  protected readonly pages = computed(() => {
    const area = this.area();
    if (!area) return [];
    const attention = this.ctx.attentionKeys();
    return visiblePages(area, this.ctx.access()).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      route: p.route,
      scope: scopeLabel(p.scope),
      attention: !!p.categoryKey && attention.has(p.categoryKey),
    }));
  });

  protected readonly related = computed(() => {
    const area = this.area();
    if (!area) return [];
    return relatedPages(area, this.ctx.access()).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      route: p.route,
      scope: scopeLabel(p.scope),
    }));
  });

  ngOnInit(): void {
    if (!this.area()) {
      void this.router.navigateByUrl('/admin/settings');
      return;
    }
    this.ctx.load();
  }
}
