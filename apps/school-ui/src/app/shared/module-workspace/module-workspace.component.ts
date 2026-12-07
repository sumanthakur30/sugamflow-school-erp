import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs/operators';
import { ModuleWorkspaceChromeService } from './module-workspace-chrome.service';
import { ModuleWorkspaceSlotDef, ModuleWorkspaceSlotId } from './module-workspace.types';
import {
  findModuleWorkspaceSlotForUrl,
  resolveModuleWorkspaceLink,
  resolveModuleWorkspaceSlot,
  visibleModuleWorkspaceSlots,
} from './module-workspace.util';

/**
 * Reusable Module Workspace host (PRE-SHELL / D2a).
 * Renders Overview / List / Add / Reports / Settings sub-nav; omits empty slots.
 * Projects page body via default ng-content. Does not invent destinations.
 */
@Component({
  selector: 'sf-module-workspace',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sf-mw">
      @if (title() || subtitle()) {
        <header class="sf-mw-head">
          @if (title()) {
            <h2>{{ title() }}</h2>
          }
          @if (subtitle()) {
            <p>{{ subtitle() }}</p>
          }
        </header>
      }

      @if (slots().length) {
        <nav class="sf-mw-slots" [attr.aria-label]="(title() || moduleLabel()) + ' sections'">
          @for (slot of slots(); track slot.id) {
            <a
              class="sf-mw-slot"
              [routerLink]="slot.primary.path"
              [queryParams]="slot.primary.queryParams"
              [class.active]="slot.id === activeSlotId()"
              [attr.aria-current]="slot.id === activeSlotId() ? 'page' : null"
              (click)="onSlotClick(slot.id, $event)"
            >
              {{ slot.label }}
            </a>
          }
        </nav>
      }

      @if (activeSlot(); as slot) {
        @if (slot.items.length > 1) {
          <nav class="sf-mw-items" [attr.aria-label]="slot.label + ' links'">
            @for (item of slot.items; track item.id) {
              <a
                class="sf-mw-item"
                [routerLink]="item.path"
                [queryParams]="item.queryParams"
                [class.active]="activeLink()?.id === item.id"
                [attr.aria-current]="activeLink()?.id === item.id ? 'page' : null"
              >
                {{ item.label }}
              </a>
            }
          </nav>
        }
      }

      <div class="sf-mw-body">
        <ng-content />
      </div>
    </section>
  `,
  styles: `
    .sf-mw {
      display: flex;
      flex-direction: column;
      gap: var(--sf-space-3, 0.75rem);
    }
    .sf-mw-head h2 {
      margin: 0 0 0.2rem;
      font-size: 1.2rem;
      font-family: var(--sf-display, inherit);
      color: var(--sf-text, #26352e);
    }
    .sf-mw-head p {
      margin: 0;
      color: var(--sf-text-muted, #64736a);
      font-size: 0.9rem;
    }
    .sf-mw-slots {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sf-space-1, 0.25rem);
      border-bottom: 1px solid var(--sf-border, #dce4df);
    }
    .sf-mw-slot {
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      padding: 0.55rem 0.85rem;
      margin-bottom: -1px;
      text-decoration: none;
      font: inherit;
      font-weight: 650;
      color: var(--sf-text-muted, #64736a);
      cursor: pointer;
      white-space: nowrap;
    }
    .sf-mw-slot:hover {
      color: var(--sf-text, #26352e);
    }
    .sf-mw-slot:focus-visible,
    .sf-mw-item:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--sf-primary, #176b45) 55%, #fff);
      outline-offset: 2px;
      border-radius: var(--sf-radius-sm, 0.45rem);
    }
    .sf-mw-slot.active {
      color: var(--sf-primary, #176b45);
      border-bottom-color: var(--sf-primary, #176b45);
    }
    .sf-mw-items {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sf-space-2, 0.5rem);
    }
    .sf-mw-item {
      display: inline-flex;
      align-items: center;
      padding: 0.35rem 0.7rem;
      border-radius: var(--sf-radius-sm, 0.45rem);
      text-decoration: none;
      font-size: 0.86rem;
      font-weight: 650;
      color: var(--sf-text-muted, #64736a);
      background: transparent;
    }
    .sf-mw-item:hover {
      color: var(--sf-text, #26352e);
      background: color-mix(in srgb, var(--sf-primary, #176b45) 8%, transparent);
    }
    .sf-mw-item.active {
      color: var(--sf-primary, #176b45);
      background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, transparent);
    }
    .sf-mw-body {
      min-width: 0;
    }
  `,
})
export class SfModuleWorkspaceComponent implements OnDestroy {
  private readonly router = inject(Router);
  private readonly chrome = inject(ModuleWorkspaceChromeService);

  /** Module name for breadcrumbs (e.g. Students). */
  readonly moduleLabel = input.required<string>();
  /** Optional workspace landing path for the Module crumb link. */
  readonly modulePath = input<string | undefined>(undefined);
  readonly moduleQueryParams = input<Record<string, string> | undefined>(undefined);
  /** Optional in-page heading (shell already shows Module › Slot). */
  readonly title = input<string>('');
  readonly subtitle = input<string>('');
  /** Slot defs; empty-item slots are omitted. */
  readonly slotDefs = input<ModuleWorkspaceSlotDef[]>([]);
  /**
   * Force a slot id (e.g. from `?slot=`). When empty, the host infers from the URL
   * or falls back to the first visible slot.
   */
  readonly activeSlotHint = input<string | null | undefined>(undefined);

  readonly slotChange = output<ModuleWorkspaceSlotId>();

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly slots = computed(() => visibleModuleWorkspaceSlots(this.slotDefs()));

  readonly activeSlot = computed(() => {
    const visible = this.slots();
    const hint = this.activeSlotHint();
    if (hint) return resolveModuleWorkspaceSlot(visible, hint);
    return findModuleWorkspaceSlotForUrl(visible, this.url());
  });

  readonly activeSlotId = computed(() => this.activeSlot()?.id ?? null);

  constructor() {
    effect(() => {
      const moduleLabel = this.moduleLabel();
      const slot = this.activeSlot();
      const modulePath = this.modulePath();
      const moduleQueryParams = this.moduleQueryParams();
      untracked(() => {
        if (!slot) {
          this.chrome.clear();
          return;
        }
        this.chrome.set({
          moduleLabel,
          modulePath,
          moduleQueryParams,
          slotId: slot.id,
          slotLabel: slot.label,
        });
      });
    });
  }

  ngOnDestroy(): void {
    this.chrome.clear();
  }

  /**
   * Prefer the best-scoring link in the active slot so parent paths
   * (e.g. `/admin/attendance`) do not stay lit on nested siblings
   * (`/admin/attendance/staff`).
   */
  activeLink() {
    const slot = this.activeSlot();
    if (!slot) return null;
    return resolveModuleWorkspaceLink(slot.items, this.url());
  }

  onSlotClick(slotId: ModuleWorkspaceSlotId, event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
    this.slotChange.emit(slotId);
  }
}
