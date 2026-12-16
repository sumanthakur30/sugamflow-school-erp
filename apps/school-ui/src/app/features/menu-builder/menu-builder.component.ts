import { Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { SIDE_NAV, TOP_NAV } from '../../layout/nav-catalog';
import { catalogAsMenu, isStarterMenu, SavedMenuNode } from '../../layout/menu-drive';
import {
  SettingsContextBarComponent,
  SettingsErrorStateComponent,
  SettingsLoadingStateComponent,
  SettingsSaveBarComponent,
} from '../../shared/settings';
import { SfPageHeaderComponent } from '../../shared/ui';
import { SettingsContextService } from '../settings-centre/settings-context.service';
import { HasUnsavedChanges, blockUnloadWhenDirty } from '../settings-centre/settings-dirty.guard';
import { screenScopeHint } from '../settings-centre/settings-screen';
import { menuTreeChanges } from './menu-tree.util';

export interface MenuNodeDraft {
  id: string;
  label: string;
  icon?: string;
  route: string;
  order: number;
  visible: boolean;
  roles: string[];
  requiredFeatureFlags: string[];
  branchIds: string[];
  children: MenuNodeDraft[];
}

@Component({
  selector: 'sf-menu-builder',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    SfPageHeaderComponent,
    SettingsContextBarComponent,
    SettingsErrorStateComponent,
    SettingsLoadingStateComponent,
    SettingsSaveBarComponent,
  ],
  templateUrl: './menu-builder.component.html',
  styleUrls: ['../../shared/admin-page.scss'],
})
export class MenuBuilderComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(ApiService);
  protected readonly ctx = inject(SettingsContextService);

  readonly breadcrumbs = [
    { label: 'Home', link: '/admin/dashboard' },
    { label: 'Settings', link: '/admin/settings' },
    { label: 'Menu Builder' },
  ];

  menus: MenuNodeDraft[] = [];
  selectedPath: number[] = [];
  draft: MenuNodeDraft | null = null;
  rolesText = '';
  flagsText = '';
  branchesText = '';
  busy = false;
  loading = true;
  loadError = '';
  saveMessage = '';
  saveError = '';
  usingLiveCatalog = false;
  private stored: MenuNodeDraft[] = [];

  ngOnInit(): void {
    this.ctx.loadCampusName();
    this.reload();
  }

  unsavedCount(): number {
    return menuTreeChanges(this.stored as never, this.menus as never);
  }

  hasUnsavedChanges(): boolean {
    return !this.loading && !this.loadError && this.unsavedCount() > 0;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    blockUnloadWhenDirty(this.hasUnsavedChanges(), event);
  }

  scopeHint(): string {
    return screenScopeHint('menu-builder', this.ctx.campusLabel(), this.ctx.sessionLabel());
  }

  discard(): void {
    this.menus = this.clone(this.stored);
    this.saveError = '';
    this.saveMessage = '';
    if (this.selectedPath.length && this.nodeAt(this.selectedPath)) {
      this.select(this.selectedPath);
    } else {
      this.draft = null;
      this.selectedPath = [];
      if (this.menus.length) {
        this.select([0]);
      }
    }
  }

  reload(): void {
    this.loading = true;
    this.loadError = '';
    this.api.get<MenuNodeDraft[]>('/api/config/menus').subscribe({
      next: (m) => {
        const loaded = (m ?? []).map((n) => this.normalize(n));
        this.usingLiveCatalog = isStarterMenu(loaded as SavedMenuNode[]);
        this.menus = this.usingLiveCatalog
          ? catalogAsMenu([...TOP_NAV, ...SIDE_NAV]).map((n) => this.normalize(n))
          : loaded;
        this.stored = this.clone(this.menus);
        this.loading = false;
        if (this.menus.length && !this.draft) {
          this.select([0]);
        } else if (this.selectedPath.length) {
          this.select(this.selectedPath);
        }
      },
      error: (err) => {
        this.loading = false;
        this.loadError = err?.error?.message ?? 'Could not load the menu.';
      },
    });
  }

  select(path: number[]): void {
    this.selectedPath = [...path];
    const node = this.nodeAt(path);
    this.draft = node ? this.clone(node) : null;
    if (this.draft) {
      this.rolesText = (this.draft.roles || []).join(', ');
      this.flagsText = (this.draft.requiredFeatureFlags || []).join(', ');
      this.branchesText = (this.draft.branchIds || []).join(', ');
    }
    this.saveError = '';
  }

  addRoot(): void {
    const n = this.menus.length + 1;
    this.menus.push(this.blankNode(`item_${n}`, `Menu ${n}`, `/admin`, n));
    this.select([this.menus.length - 1]);
  }

  addChild(): void {
    if (!this.selectedPath.length) return;
    const parent = this.nodeAt(this.selectedPath);
    if (!parent) return;
    const n = (parent.children?.length || 0) + 1;
    parent.children = parent.children || [];
    parent.children.push(
      this.blankNode(`${parent.id}_child_${n}`, `Child ${n}`, parent.route || '/admin', n),
    );
    this.select([...this.selectedPath, parent.children.length - 1]);
  }

  removeSelected(): void {
    if (!this.selectedPath.length) return;
    if (this.selectedPath.length === 1) {
      this.menus.splice(this.selectedPath[0], 1);
      this.draft = null;
      this.selectedPath = [];
      return;
    }
    const parentPath = this.selectedPath.slice(0, -1);
    const parent = this.nodeAt(parentPath);
    const idx = this.selectedPath[this.selectedPath.length - 1];
    parent?.children?.splice(idx, 1);
    this.select(parentPath);
  }

  applyDraft(): void {
    if (!this.draft || !this.selectedPath.length) return;
    this.draft.roles = this.splitCsv(this.rolesText);
    this.draft.requiredFeatureFlags = this.splitCsv(this.flagsText);
    this.draft.branchIds = this.splitCsv(this.branchesText);
    const target = this.nodeAt(this.selectedPath);
    if (!target) return;
    // Preserve children from tree; update scalar fields from draft
    target.id = this.draft.id;
    target.label = this.draft.label;
    target.icon = this.draft.icon;
    target.route = this.draft.route;
    target.order = Number(this.draft.order) || 0;
    target.visible = !!this.draft.visible;
    target.roles = [...this.draft.roles];
    target.requiredFeatureFlags = [...this.draft.requiredFeatureFlags];
    target.branchIds = [...this.draft.branchIds];
  }

  save(): void {
    if (this.busy) return;
    this.applyDraft();
    this.busy = true;
    this.saveError = '';
    this.saveMessage = '';
    this.api.put<MenuNodeDraft[]>('/api/config/menus', this.menus).subscribe({
      next: (saved) => {
        this.busy = false;
        this.menus = (saved ?? []).map((n) => this.normalize(n));
        this.usingLiveCatalog = false;
        this.stored = this.clone(this.menus);
        this.saveMessage = 'Menu tree saved. The school shell now uses this menu.';
        if (this.selectedPath.length) {
          this.select(this.selectedPath);
        }
      },
      error: (err) => {
        this.busy = false;
        this.saveError = err?.error?.message ?? 'Not saved. Try again.';
      },
    });
  }

  private nodeAt(path: number[]): MenuNodeDraft | null {
    let cur: MenuNodeDraft[] | undefined = this.menus;
    let node: MenuNodeDraft | null = null;
    for (const idx of path) {
      if (!cur || !cur[idx]) return null;
      node = cur[idx];
      cur = node.children;
    }
    return node;
  }

  private blankNode(id: string, label: string, route: string, order: number): MenuNodeDraft {
    return {
      id,
      label,
      icon: '',
      route,
      order,
      visible: true,
      roles: [],
      requiredFeatureFlags: [],
      branchIds: [],
      children: [],
    };
  }

  private normalize(n: any): MenuNodeDraft {
    return {
      id: n?.id || '',
      label: n?.label || '',
      icon: n?.icon || '',
      route: n?.route || '',
      order: n?.order ?? 0,
      visible: n?.visible !== false,
      roles: Array.isArray(n?.roles) ? [...n.roles] : [],
      requiredFeatureFlags: Array.isArray(n?.requiredFeatureFlags)
        ? [...n.requiredFeatureFlags]
        : [],
      branchIds: Array.isArray(n?.branchIds) ? [...n.branchIds] : [],
      children: Array.isArray(n?.children) ? n.children.map((c: any) => this.normalize(c)) : [],
    };
  }

  private splitCsv(text: string): string[] {
    return (text || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  private clone<T>(v: T): T {
    return JSON.parse(JSON.stringify(v ?? null));
  }
}
