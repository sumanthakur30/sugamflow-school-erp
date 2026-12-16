import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { SettingsDisclosureComponent, SettingsLoadingStateComponent } from '../../shared/settings';
import { AreaRow, AreaSection, FormListItem, buildFormsArea } from './forms-area';
import { canOpenPage } from './settings-access';
import { SettingsContextService } from './settings-context.service';
import { findPage } from './settings-registry';

/** Forms & Customisation: where each form and customisation is edited. Links only, no editor. */
@Component({
  selector: 'sf-forms-area-panel',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, SettingsDisclosureComponent, SettingsLoadingStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sf-settings-loading-state [rows]="4" />
    } @else {
      @if (formsFailed()) {
        <p class="note" role="status">The list of forms could not be loaded, so individual forms are not shown. The other screens below still work.</p>
      }
      @for (s of sections(); track s.id) {
        @if (s.collapsed) {
          <sf-settings-disclosure [title]="s.title" [description]="s.description">
            <ul class="rows" role="list">
              @for (r of s.rows; track r.id) {
                <ng-container *ngTemplateOutlet="row; context: { $implicit: r }" />
              }
            </ul>
          </sf-settings-disclosure>
        } @else {
          <section class="sec" [attr.aria-labelledby]="'forms-area-' + s.id">
            <h3 [id]="'forms-area-' + s.id">{{ s.title }}</h3>
            <p class="desc">{{ s.description }}</p>
            <ul class="rows" role="list">
              @for (r of s.rows; track r.id) {
                <ng-container *ngTemplateOutlet="row; context: { $implicit: r }" />
              }
            </ul>
          </section>
        }
      }
    }

    <ng-template #row let-r>
      <li class="row" [attr.data-row]="r.id">
        <div class="main">
          <span class="title">{{ r.title }}</span>
          <span class="controls">{{ r.controls }}</span>
          <span class="meta">
            {{ r.scope }}
            @if (r.usedBy.length) {
              <span aria-hidden="true"> · </span>Used by {{ r.usedBy.join(', ') }}
            }
          </span>
          @if (r.also.length) {
            <span class="also">
              Also:
              @for (a of r.also; track a.pageId; let last = $last) {
                <a [routerLink]="a.path" [queryParams]="a.queryParams">{{ a.label }}</a>@if (!last) {<span>, </span>}
              }
            </span>
          }
        </div>
        <a class="open" [routerLink]="r.open.path" [queryParams]="r.open.queryParams">{{ r.open.label }}<span aria-hidden="true"> &rarr;</span></a>
      </li>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    sf-settings-disclosure {
      display: block;
      margin-bottom: var(--sf-space-4, 1rem);
    }
    .sec {
      margin-bottom: var(--sf-space-4, 1rem);
    }
    h3 {
      margin: 0;
      font-size: 1rem;
    }
    .desc,
    .note {
      margin: 0.15rem 0 var(--sf-space-2, 0.5rem);
      font-size: 0.85rem;
      color: var(--sf-text-muted, #64736a);
    }
    .rows {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--sf-space-2, 0.5rem);
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sf-space-3, 0.75rem);
      padding: var(--sf-space-3, 0.75rem) var(--sf-space-4, 1rem);
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
    }
    .main {
      display: grid;
      gap: 0.15rem;
      min-width: 0;
    }
    .title {
      font-weight: 600;
    }
    .controls {
      font-size: 0.88rem;
    }
    .meta,
    .also {
      font-size: 0.8rem;
      color: var(--sf-text-muted, #64736a);
    }
    .also a {
      color: var(--sf-primary, #176b45);
    }
    .open {
      flex: none;
      font-weight: 600;
      color: var(--sf-primary, #176b45);
      text-decoration: none;
      white-space: nowrap;
    }
    .open:hover,
    .open:focus-visible {
      text-decoration: underline;
    }
    @media (max-width: 640px) {
      .row {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `,
})
export class FormsAreaPanelComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly ctx = inject(SettingsContextService);

  protected readonly forms = signal<FormListItem[] | null>(null);
  protected readonly formsFailed = signal(false);
  protected readonly formsLoaded = signal(false);
  protected readonly loading = computed(() => this.ctx.loading() || !this.formsLoaded());

  protected readonly sections = computed<AreaSection[]>(() => {
    const access = this.ctx.access();
    return buildFormsArea(this.forms(), (pageId) => {
      const page = findPage(pageId);
      return !!page && canOpenPage(page, access);
    });
  });

  ngOnInit(): void {
    this.ctx.load();
    this.api
      .get<FormListItem[]>('/api/forms')
      .pipe(catchError(() => of(null)))
      .subscribe((list) => {
        this.formsFailed.set(list === null);
        this.forms.set(list === null ? null : Array.isArray(list) ? list : []);
        this.formsLoaded.set(true);
      });
  }
}

export type { AreaRow };
