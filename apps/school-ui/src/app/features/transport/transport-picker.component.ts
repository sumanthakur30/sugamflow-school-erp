import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import {
  EMPTY_TRANSPORT_SELECTION,
  RouteChoice,
  TransportSelection,
  choiceValue,
  findChoice,
  isLegacyStop,
  selectRoute,
  selectStop,
  stopOptions,
} from './transport-link.util';

const STORED_ROUTE = '__stored__';

/**
 * Route select followed by a stop select. The stop list is the stops of the chosen route. A route or
 * stop saved before routes were linked stays visible instead of turning blank.
 */
@Component({
  selector: 'sf-transport-picker',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="tp" [class.tp-compact]="compact">
      <label class="tp-field">
        @if (!compact) {
          <span>{{ routeLabel }}</span>
        }
        <select
          [attr.aria-label]="ariaPrefix + 'Transport route'"
          [disabled]="disabled"
          (change)="onRoute($any($event.target).value)"
        >
          <option value="" [selected]="!hasRoute()">Select route</option>
          @for (c of choices; track c.id + '|' + c.key) {
            <option [value]="value(c)" [selected]="isSelected(c)">{{ c.label }}</option>
          }
          @if (storedRouteOnly()) {
            <option [value]="stored" selected>{{ selection.routeName || selection.routeKey }} (not in route list)</option>
          }
        </select>
      </label>
      <label class="tp-field">
        @if (!compact) {
          <span>{{ stopLabel }}</span>
        }
        <select
          [attr.aria-label]="ariaPrefix + 'Transport stop'"
          [disabled]="disabled || (!hasRoute() && !selection.stop)"
          (change)="onStop($any($event.target).value)"
        >
          <option value="" [selected]="!selection.stop">Select stop</option>
          @for (o of stops(); track o.value) {
            <option [value]="o.value" [selected]="o.value === selection.stop">{{ o.label }}</option>
          }
        </select>
      </label>
      @if (!compact && legacy()) {
        <span class="tp-hint">Typed before routes were linked. Pick a route and stop to link it.</span>
      }
      @if (!compact && hasRoute() && !stops().length) {
        <span class="tp-hint">This route has no stops listed yet.</span>
      }
      @if (!compact && !choices.length) {
        <span class="tp-hint">No transport route is configured yet.</span>
      }
    </div>
  `,
  styles: `
    .tp {
      display: contents;
    }
    .tp-compact {
      display: flex;
      gap: 0.35rem;
    }
    .tp-compact select {
      min-width: 8rem;
    }
    .tp-field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .tp-hint {
      grid-column: 1 / -1;
      color: var(--sf-muted, #5b6b64);
      font-size: 0.8rem;
    }
  `,
})
export class TransportPickerComponent {
  @Input() choices: RouteChoice[] = [];
  @Input() selection: TransportSelection = EMPTY_TRANSPORT_SELECTION;
  @Input() compact = false;
  @Input() disabled = false;
  @Input() routeLabel = 'Transport route';
  @Input() stopLabel = 'Transport stop';
  /** Prefix for screen reader labels, for example a student name in a grid. */
  @Input() ariaPrefix = '';
  @Output() selectionChange = new EventEmitter<TransportSelection>();

  readonly stored = STORED_ROUTE;

  value = choiceValue;

  hasRoute(): boolean {
    return !!(this.selection.routeId || this.selection.routeKey);
  }

  isSelected(choice: RouteChoice): boolean {
    return findChoice(this.choices, this.selection) === choice;
  }

  storedRouteOnly(): boolean {
    return this.hasRoute() && !findChoice(this.choices, this.selection);
  }

  stops() {
    return stopOptions(this.choices, this.selection);
  }

  legacy(): boolean {
    return isLegacyStop(this.selection) || (this.stops()[0]?.legacy ?? false);
  }

  onRoute(value: string): void {
    if (value === STORED_ROUTE) return;
    this.selectionChange.emit(selectRoute(this.choices, value, this.selection));
  }

  onStop(stop: string): void {
    this.selectionChange.emit(selectStop(this.selection, stop));
  }
}
