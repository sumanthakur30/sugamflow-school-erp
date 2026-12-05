-- Slice 6 leftover: structured Inventory & Assets (additive; desk/INVENTORY remains).
CREATE TABLE IF NOT EXISTS inventory_item (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  sku VARCHAR(64) NOT NULL,
  name VARCHAR(191) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
  unit VARCHAR(32) NOT NULL DEFAULT 'PCS',
  quantity NUMERIC(14, 2) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14, 2),
  location VARCHAR(128),
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  notes TEXT,
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_item_org_sku
  ON inventory_item (organization_id, sku);

CREATE INDEX IF NOT EXISTS ix_inventory_item_org_status
  ON inventory_item (organization_id, status, category);

CREATE TABLE IF NOT EXISTS inventory_asset (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  asset_tag VARCHAR(64) NOT NULL,
  name VARCHAR(191) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'EQUIPMENT',
  serial_no VARCHAR(128),
  assigned_to VARCHAR(191),
  location VARCHAR(128),
  purchase_date DATE,
  purchase_cost NUMERIC(14, 2),
  condition_label VARCHAR(32) NOT NULL DEFAULT 'GOOD',
  status VARCHAR(32) NOT NULL DEFAULT 'IN_SERVICE',
  notes TEXT,
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_inventory_asset_org_tag
  ON inventory_asset (organization_id, asset_tag);

CREATE INDEX IF NOT EXISTS ix_inventory_asset_org_status
  ON inventory_asset (organization_id, status, category);

CREATE TABLE IF NOT EXISTS inventory_movement (
  id UUID PRIMARY KEY,
  organization_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64),
  item_id UUID NOT NULL,
  movement_type VARCHAR(32) NOT NULL,
  quantity NUMERIC(14, 2) NOT NULL,
  balance_after NUMERIC(14, 2) NOT NULL,
  reference_note VARCHAR(255),
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_inventory_movement_item
  ON inventory_movement (organization_id, item_id, created_at DESC);
