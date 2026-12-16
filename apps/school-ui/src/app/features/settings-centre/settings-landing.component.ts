import { ChangeDetectionStrategy, Component, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SfSkeletonComponent } from '../../shared/ui/layout-primitives.component';
import {
  SettingsCategoryCardComponent,
  SettingsContextBarComponent,
  SettingsPageHeaderComponent,
  SettingsSearchComponent,
  SettingsSearchResult,
} from '../../shared/settings';
import { NavPrefsService } from '../../layout/nav-prefs.service';
import { visiblePages } from './settings-access';
import { areaScopeLabel } from './settings-area-scope';
import { recentPages, searchGlobal } from './settings-global-search';
import { SettingsContextService } from './settings-context.service';
import { toSearchResults, urlForResult } from './settings-search-binding';
import { SETTINGS_AREAS, areaUrl, queryOf } from './settings-registry';

/** New `/admin/settings` landing: areas, recent items and one search box. UI only. */
@Component({
  selector: 'sf-settings-landing',
  standalone: true,
  imports: [
    RouterLink,
    SfSkeletonComponent,
    SettingsPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsCategoryCardComponent,
    SettingsSearchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './settings-landing.component.scss',
  template: `
    <section class="landing">
      <sf-settings-page-header
        title="Settings Centre"
        subtitle="Manage how your school works. Choose an area, or search for any setting."
        [root]="true"
      />

      <sf-settings-context-bar
        [organisation]="ctx.organisationName()"
        [campus]="ctx.campusLabel()"
        [session]="ctx.sessionLabel()"
        hint="Change campus or session in the top bar."
      />

      <div class="search-row">
        <sf-settings-search
          [query]="query()"
          [results]="results()"
          (queryChange)="query.set($event)"
          (selected)="open($event)"
        />
      </div>

      @if (recent().length) {
        <h2>Recently visited</h2>
        <ul class="recent" role="list">
          @for (page of recent(); track page.id) {
            <li>
              <a [routerLink]="link(page.route).path" [queryParams]="link(page.route).queryParams">{{ page.title }}</a>
            </li>
          }
        </ul>
      }

      <h2>All settings</h2>
      @if (ctx.loading()) {
        <sf-skeleton [rows]="4" height="3.5rem" />
      } @else if (!areas().length) {
        <p class="empty" role="status">No settings areas are available for your role and plan.</p>
      } @else {
        <div class="grid">
          @for (area of areas(); track area.slug) {
            <sf-settings-category-card
              [title]="area.title"
              [description]="area.description"
              [route]="area.url"
              [meta]="area.count === 1 ? '1 page' : area.count + ' pages'"
              [scope]="area.scope"
              [attention]="area.attention"
            />
          }
        </div>
      }

      @if (advanced(); as adv) {
        <div class="advanced">
          <span>Need a raw setting that support asked you to change?</span>
          <a [routerLink]="adv.url">Advanced configuration</a>
        </div>
      }
      <p class="classic">
        Prefer the previous layout? <a routerLink="/admin/settings" [queryParams]="{ legacy: 1 }">Open the classic settings page</a>.
      </p>
    </section>
  `,
})
export class SettingsLandingComponent implements OnInit {
  protected readonly ctx = inject(SettingsContextService);
  private readonly router = inject(Router);
  private readonly prefs = inject(NavPrefsService);
  private readonly search = viewChild(SettingsSearchComponent);

  protected readonly query = signal('');

  private readonly hits = computed(() =>
    searchGlobal(this.query(), this.ctx.access(), { fieldsByCategory: this.ctx.fieldsByCategory() }),
  );
  protected readonly results = computed(() => toSearchResults(this.hits()));

  protected readonly recent = computed(() =>
    this.prefs.showRecentlyVisited() ? recentPages(this.prefs.recent(), this.ctx.access()) : [],
  );

  private readonly cards = computed(() => {
    const access = this.ctx.access();
    const attention = this.ctx.attentionKeys();
    return SETTINGS_AREAS.map((area) => {
      const pages = visiblePages(area, access);
      return {
        slug: area.slug,
        title: area.title,
        description: area.description,
        advanced: !!area.advanced,
        url: areaUrl(area.slug),
        count: pages.length,
        scope: areaScopeLabel(pages),
        attention: pages.some((p) => !!p.categoryKey && attention.has(p.categoryKey)),
      };
    }).filter((c) => c.count > 0);
  });
  protected readonly areas = computed(() => this.cards().filter((c) => !c.advanced));
  protected readonly advanced = computed(() => this.cards().find((c) => c.advanced) ?? null);

  ngOnInit(): void {
    this.ctx.load();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const el = event.target as HTMLElement | null;
    const tag = el?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
    event.preventDefault();
    this.search()?.focus();
  }

  protected open(result: SettingsSearchResult): void {
    const url = urlForResult(this.hits(), result);
    if (url) {
      this.query.set('');
      void this.router.navigateByUrl(url);
    }
  }

  protected link(route: string): { path: string; queryParams: Record<string, string> } {
    return queryOf(route);
  }
}
