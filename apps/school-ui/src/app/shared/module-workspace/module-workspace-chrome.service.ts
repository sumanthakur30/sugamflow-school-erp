import { Injectable, signal } from '@angular/core';
import { ModuleWorkspaceChromeState } from './module-workspace.types';

/**
 * Lets `sf-module-workspace` publish Module › Slot crumbs to `sf-shell`
 * without each feature page duplicating breadcrumb markup (PRE-SHELL).
 */
@Injectable({ providedIn: 'root' })
export class ModuleWorkspaceChromeService {
  readonly state = signal<ModuleWorkspaceChromeState | null>(null);

  set(next: ModuleWorkspaceChromeState): void {
    this.state.set(next);
  }

  clear(): void {
    this.state.set(null);
  }
}
