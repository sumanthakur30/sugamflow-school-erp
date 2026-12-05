import { Injectable, computed, inject, signal } from '@angular/core';
import { ModuleBootstrapService } from './module-bootstrap.service';

/**
 * Tracks modules whose bootstrap is unreachable (503 / network) so nav can
 * hide them (D7 hide-on-fail) until the next successful probe.
 */
@Injectable({ providedIn: 'root' })
export class ModuleRuntimeHealthService {
  private readonly modules = inject(ModuleBootstrapService);
  private readonly unhealthyPaths = signal<ReadonlySet<string>>(new Set());

  readonly unhealthy = computed(() => this.unhealthyPaths());

  isUnhealthy(path: string): boolean {
    return this.unhealthyPaths().has(path);
  }

  markHealthy(path: string): void {
    if (!this.unhealthyPaths().has(path)) {
      return;
    }
    const next = new Set(this.unhealthyPaths());
    next.delete(path);
    this.unhealthyPaths.set(next);
  }

  markUnhealthy(path: string): void {
    if (this.unhealthyPaths().has(path)) {
      return;
    }
    const next = new Set(this.unhealthyPaths());
    next.add(path);
    this.unhealthyPaths.set(next);
  }

  clear(): void {
    this.unhealthyPaths.set(new Set());
  }

  /** Fire-and-forget probes; updates unhealthy set from results. */
  probe(paths: string[]): void {
    for (const path of paths) {
      this.modules.load(path, true).subscribe({
        next: () => this.markHealthy(path),
        error: (err) => {
          if (ModuleBootstrapService.isServiceUnavailable(err)) {
            this.markUnhealthy(path);
          } else if (ModuleBootstrapService.isFeatureDisabled(err)) {
            // Plan-off is handled by entitlements; do not treat as runtime unhealthy.
            this.markHealthy(path);
          } else {
            // Config/form issues: keep nav visible; page shows degraded empty shell.
            this.markHealthy(path);
          }
        },
      });
    }
  }
}
