import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { InventoryWorkspaceComponent } from './inventory-workspace.component';

type InventoryTab = 'items' | 'assets';

@Component({
  selector: 'sf-inventory',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, InventoryWorkspaceComponent],
  templateUrl: './inventory.component.html',
  styleUrls: ['../../shared/admin-page.scss', './inventory.component.scss'],
})
export class InventoryComponent implements OnInit {
  private readonly api = inject(ApiService);

  tab: InventoryTab = 'items';
  loading = true;
  saving = false;
  error = '';
  status = '';
  summary: Record<string, number> = {};
  items: any[] = [];
  assets: any[] = [];

  itemDraft = this.emptyItem();
  assetDraft = this.emptyAsset();
  moveDraft = { itemId: '', movementType: 'IN', quantity: 1, referenceNote: '' };

  ngOnInit(): void {
    this.reload();
  }

  select(tab: InventoryTab): void {
    this.tab = tab;
    this.status = '';
    this.error = '';
  }

  reload(): void {
    this.loading = true;
    this.error = '';
    let pending = 3;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.loading = false;
      }
    };
    this.api.get<any>('/api/student/inventory/summary').subscribe({
      next: (row) => {
        this.summary = row || {};
        done();
      },
      error: (err) => {
        this.error = err?.error?.message ?? 'Could not load inventory summary';
        done();
      },
    });
    this.api.get<any[]>('/api/student/inventory/items').subscribe({
      next: (rows) => {
        this.items = rows || [];
        done();
      },
      error: () => done(),
    });
    this.api.get<any[]>('/api/student/inventory/assets').subscribe({
      next: (rows) => {
        this.assets = rows || [];
        done();
      },
      error: () => done(),
    });
  }

  saveItem(): void {
    this.saving = true;
    this.error = '';
    const body = { ...this.itemDraft };
    const req = body.id
      ? this.api.put(`/api/student/inventory/items/${body.id}`, body)
      : this.api.post('/api/student/inventory/items', body);
    req.subscribe({
      next: () => {
        this.status = 'Item saved';
        this.itemDraft = this.emptyItem();
        this.saving = false;
        this.reload();
      },
      error: (err) => {
        this.error = err?.error?.message ?? 'Item save failed';
        this.saving = false;
      },
    });
  }

  editItem(row: any): void {
    this.itemDraft = {
      id: row.id,
      sku: row.sku,
      name: row.name,
      category: row.category,
      unit: row.unit,
      reorderLevel: row.reorderLevel,
      unitCost: row.unitCost,
      location: row.location,
      status: row.status,
      notes: row.notes || '',
      quantity: row.quantity,
    };
    this.tab = 'items';
  }

  moveStock(): void {
    if (!this.moveDraft.itemId) {
      this.error = 'Choose an item to move stock';
      return;
    }
    this.saving = true;
    this.api
      .post(`/api/student/inventory/items/${this.moveDraft.itemId}/movements`, this.moveDraft)
      .subscribe({
        next: () => {
          this.status = 'Stock movement recorded';
          this.moveDraft = { itemId: '', movementType: 'IN', quantity: 1, referenceNote: '' };
          this.saving = false;
          this.reload();
        },
        error: (err) => {
          this.error = err?.error?.message ?? 'Stock movement failed';
          this.saving = false;
        },
      });
  }

  saveAsset(): void {
    this.saving = true;
    this.error = '';
    const body = { ...this.assetDraft };
    const req = body.id
      ? this.api.put(`/api/student/inventory/assets/${body.id}`, body)
      : this.api.post('/api/student/inventory/assets', body);
    req.subscribe({
      next: () => {
        this.status = 'Asset saved';
        this.assetDraft = this.emptyAsset();
        this.saving = false;
        this.reload();
      },
      error: (err) => {
        this.error = err?.error?.message ?? 'Asset save failed';
        this.saving = false;
      },
    });
  }

  editAsset(row: any): void {
    this.assetDraft = {
      id: row.id,
      assetTag: row.assetTag,
      name: row.name,
      category: row.category,
      serialNo: row.serialNo || '',
      assignedTo: row.assignedTo || '',
      location: row.location || '',
      purchaseDate: row.purchaseDate || '',
      purchaseCost: row.purchaseCost,
      conditionLabel: row.conditionLabel || 'GOOD',
      status: row.status,
      notes: row.notes || '',
    };
    this.tab = 'assets';
  }

  private emptyItem() {
    return {
      id: '',
      sku: '',
      name: '',
      category: 'GENERAL',
      unit: 'PCS',
      reorderLevel: 5,
      unitCost: null as number | null,
      location: '',
      status: 'ACTIVE',
      notes: '',
      quantity: 0,
    };
  }

  private emptyAsset() {
    return {
      id: '',
      assetTag: '',
      name: '',
      category: 'EQUIPMENT',
      serialNo: '',
      assignedTo: '',
      location: '',
      purchaseDate: '',
      purchaseCost: null as number | null,
      conditionLabel: 'GOOD',
      status: 'IN_SERVICE',
      notes: '',
    };
  }
}
