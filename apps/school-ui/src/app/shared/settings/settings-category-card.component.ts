import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

let nextCardId = 0;

/**
 * One link card for an area or a page. The whole card is a single link, so it is one tab stop and
 * its title is the accessible name. No decorative icon: the title carries the meaning.
 */
@Component({
  selector: 'sf-settings-category-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="card" [routerLink]="path()" [queryParams]="queryParams()" [attr.aria-describedby]="descId">
      <span class="head">
        <span class="title">{{ title() }}</span>
        @if (meta()) {
          <span class="tag">{{ meta() }}</span>
        }
        @if (attention()) {
          <span class="dot" aria-hidden="true"></span>
          <span class="sr">Needs attention</span>
        }
      </span>
      <span class="desc" [id]="descId">{{ description() }}</span>
      @if (scope()) {
        <span class="scope">{{ scope() }}</span>
      }
    </a>
  `,
  styles: `
    :host {
      display: block;
    }
    .card {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      height: 100%;
      box-sizing: border-box;
      padding: 0.85rem 1rem;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: var(--sf-radius, 8px);
      color: var(--sf-text, #26352e);
      text-decoration: none;
    }
    .card:hover {
      border-color: var(--sf-primary, #176b45);
    }
    .card:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .title {
      font-weight: 700;
      font-size: 1rem;
      margin-right: auto;
    }
    .tag {
      font-size: 0.75rem;
      padding: 0.05rem 0.5rem;
      border-radius: 999px;
      background: var(--sf-table-head, #e8efeb);
      color: var(--sf-text, #26352e);
      white-space: nowrap;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--sf-warning-strong, #c2410c);
    }
    .desc {
      color: var(--sf-text-muted, #64736a);
      font-size: 0.9rem;
      line-height: 1.35;
    }
    .scope {
      margin-top: auto;
      padding-top: 0.25rem;
      font-size: 0.78rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
  `,
})
export class SettingsCategoryCardComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  /** Route, optionally with a query string (`/admin/id-cards?configure=fields`). */
  readonly route = input.required<string>();
  readonly meta = input<string>('');
  readonly scope = input<string>('');
  readonly attention = input<boolean>(false);

  readonly path = computed(() => this.route().split('?')[0]);
  readonly queryParams = computed<Record<string, string>>(() => {
    const query = this.route().split('?')[1] ?? '';
    const out: Record<string, string> = {};
    for (const pair of query.split('&').filter(Boolean)) {
      const [k, v = ''] = pair.split('=');
      out[decodeURIComponent(k)] = decodeURIComponent(v);
    }
    return out;
  });

  protected readonly descId = `sf-settings-card-${nextCardId++}`;
}
