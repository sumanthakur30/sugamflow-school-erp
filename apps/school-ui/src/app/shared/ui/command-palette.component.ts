import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { SfIconComponent } from './icon.component';

export interface PaletteEntry {
  id: string;
  label: string;
  /** Section heading, e.g. "Pages", "Actions", "Students". */
  group: string;
  url: string;
  hint?: string;
  icon?: string;
  keywords?: string;
}

const MAX_LOCAL = 8;

export function rankEntries(entries: PaletteEntry[], query: string, limit = MAX_LOCAL): PaletteEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries.slice(0, limit);
  const scored: Array<{ entry: PaletteEntry; score: number }> = [];
  for (const entry of entries) {
    const label = entry.label.toLowerCase();
    const extra = `${entry.hint ?? ''} ${entry.keywords ?? ''}`.toLowerCase();
    let score = 0;
    if (label === q) score = 100;
    else if (label.startsWith(q)) score = 80;
    else if (label.split(/[\s/&-]+/).some((word) => word.startsWith(q))) score = 60;
    else if (label.includes(q)) score = 40;
    else if (extra.includes(q)) score = 20;
    if (score) scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label))
    .slice(0, limit)
    .map((row) => row.entry);
}

/** Ctrl+K style launcher. The host owns the hotkey and passes entries; remote hits come from `search`. */
@Component({
  selector: 'sf-command-palette',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="sf-cp-backdrop" (click)="closed.emit()"></div>
      <div class="sf-cp" role="dialog" aria-modal="true" aria-label="Search and jump">
        <div class="sf-cp-input">
          <sf-icon name="search" />
          <input
            #box
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="sf-cp-list"
            [attr.aria-activedescendant]="results().length ? 'sf-cp-opt-' + activeIndex() : null"
            [placeholder]="placeholder()"
            [value]="query()"
            (input)="onInput($any($event.target).value)"
            (keydown)="onKey($event)"
            autocomplete="off"
            spellcheck="false"
          />
          <kbd>Esc</kbd>
        </div>
        <ul class="sf-cp-list" id="sf-cp-list" role="listbox">
          @for (entry of results(); track entry.group + entry.id; let i = $index) {
            @if (i === 0 || results()[i - 1].group !== entry.group) {
              <li class="sf-cp-group" role="presentation">{{ entry.group }}</li>
            }
            <li
              role="option"
              [id]="'sf-cp-opt-' + i"
              [attr.aria-selected]="i === activeIndex()"
              [class.active]="i === activeIndex()"
              (mousemove)="activeIndex.set(i)"
              (click)="pick(entry)"
            >
              <sf-icon [name]="entry.icon || 'file'" [size]="16" />
              <span class="label">{{ entry.label }}</span>
              @if (entry.hint) {
                <span class="hint">{{ entry.hint }}</span>
              }
            </li>
          } @empty {
            <li class="sf-cp-empty" role="presentation">
              {{ searching() ? 'Searching…' : query().trim() ? 'No matches' : 'Type to search' }}
            </li>
          }
          @if (searching() && results().length) {
            <li class="sf-cp-empty" role="presentation">Searching…</li>
          }
        </ul>
        <div class="sf-cp-foot"><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> open · <kbd>Ctrl</kbd>+<kbd>K</kbd> toggle</div>
      </div>
    }
  `,
  styles: `
    .sf-cp-backdrop {
      position: fixed;
      inset: 0;
      z-index: 950;
      background: rgba(15, 23, 42, 0.4);
    }
    .sf-cp {
      position: fixed;
      z-index: 951;
      top: 12vh;
      left: 50%;
      transform: translateX(-50%);
      width: min(640px, calc(100vw - 1.5rem));
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 12px;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.3);
      overflow: hidden;
    }
    .sf-cp-input {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--sf-border, #dce4df);
      color: var(--sf-text-muted, #64736a);
    }
    .sf-cp-input input {
      flex: 1;
      border: 0;
      outline: none;
      font-size: 1rem;
      background: transparent;
      color: var(--sf-text, #26352e);
    }
    .sf-cp-list {
      list-style: none;
      margin: 0;
      padding: 0.35rem;
      max-height: min(60vh, 420px);
      overflow-y: auto;
    }
    .sf-cp-group {
      padding: 0.5rem 0.6rem 0.25rem;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sf-text-muted, #64736a);
    }
    li[role='option'] {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.5rem 0.6rem;
      border-radius: 8px;
      cursor: pointer;
    }
    li[role='option'].active {
      background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, #fff);
      color: var(--sf-primary, #176b45);
    }
    .label {
      flex: 1;
      min-width: 0;
      font-weight: 600;
    }
    .hint {
      font-size: 0.78rem;
      color: var(--sf-text-muted, #64736a);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 45%;
    }
    .sf-cp-empty {
      padding: 0.9rem 0.6rem;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-cp-foot {
      padding: 0.45rem 1rem;
      border-top: 1px solid var(--sf-border, #dce4df);
      font-size: 0.72rem;
      color: var(--sf-text-muted, #64736a);
    }
    kbd {
      display: inline-block;
      padding: 0 0.3rem;
      margin: 0 0.1rem;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 4px;
      font-size: 0.7rem;
      font-family: inherit;
      background: #f8faf9;
    }
  `,
})
export class SfCommandPaletteComponent {
  readonly open = input<boolean>(false);
  readonly entries = input<PaletteEntry[]>([]);
  /** Shown when the query is empty (e.g. favorites and recent pages). */
  readonly suggestions = input<PaletteEntry[]>([]);
  readonly search = input<((query: string) => Observable<PaletteEntry[]>) | null>(null);
  readonly placeholder = input<string>('Search pages, actions, students…');
  readonly closed = output<void>();
  readonly choose = output<PaletteEntry>();

  readonly query = signal('');
  readonly activeIndex = signal(0);
  readonly remote = signal<PaletteEntry[]>([]);
  readonly searching = signal(false);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly queries = new Subject<string>();

  readonly results = computed(() => {
    const q = this.query().trim();
    if (!q) {
      const seen = new Set<string>();
      return [...this.suggestions(), ...this.entries().filter((e) => e.group === 'Actions')].filter((entry) => {
        const key = entry.group + entry.url;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    const groups = new Map<string, PaletteEntry[]>();
    for (const entry of this.entries()) {
      const list = groups.get(entry.group) ?? [];
      list.push(entry);
      groups.set(entry.group, list);
    }
    const local: PaletteEntry[] = [];
    for (const list of groups.values()) {
      local.push(...rankEntries(list, q));
    }
    return [...local, ...this.remote()];
  });

  constructor() {
    this.queries
      .pipe(
        debounceTime(220),
        switchMap((q) => {
          const search = this.search();
          if (!search || q.trim().length < 2) {
            return of([] as PaletteEntry[]);
          }
          this.searching.set(true);
          return search(q.trim()).pipe(catchError(() => of([] as PaletteEntry[])));
        }),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((hits) => {
        this.remote.set(hits);
        this.searching.set(false);
      });

    effect(() => {
      if (this.open()) {
        this.query.set('');
        this.remote.set([]);
        this.activeIndex.set(0);
        const box = this.box();
        setTimeout(() => box?.nativeElement.focus());
      }
    });
  }

  onInput(value: string): void {
    this.query.set(value);
    this.activeIndex.set(0);
    this.remote.set([]);
    this.queries.next(value);
  }

  onKey(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (count) this.activeIndex.set((this.activeIndex() + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (count) this.activeIndex.set((this.activeIndex() - 1 + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const entry = this.results()[this.activeIndex()];
      if (entry) this.pick(entry);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closed.emit();
    }
  }

  pick(entry: PaletteEntry): void {
    this.choose.emit(entry);
  }
}
