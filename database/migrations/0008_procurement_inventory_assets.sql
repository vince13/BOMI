-- BOMI-IMPL-008 procurement, stock, and the shared asset register.
-- A requisition, an order, a goods receipt, and an invoice match are separate records.
-- A receipt records stock. It does not create an invoice, a payment, or a journal.
-- A count records a discrepancy. It does not change stock. An adjustment is a separate movement.
-- An asset is not a stock item. It has an owner, a location, a cost link, and an evidence reference.
-- This file does not post a journal and does not enforce authority_limits.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111129', 'procurement.read', 'Read procurement', 'shared', 'Read suppliers, requisitions, orders, receipts, and invoice matches at one organisational node.'),
  ('11111111-1111-4111-8111-111111111130', 'procurement.manage_suppliers', 'Manage suppliers', 'shared', 'Record a supplier at one organisational node.'),
  ('11111111-1111-4111-8111-111111111131', 'procurement.request', 'Request goods', 'shared', 'Record a requisition at one organisational node. A requisition is not an order.'),
  ('11111111-1111-4111-8111-111111111132', 'procurement.order', 'Order goods', 'shared', 'Record a purchase order at one organisational node. An order is not a receipt.'),
  ('11111111-1111-4111-8111-111111111133', 'procurement.receive', 'Receive goods', 'shared', 'Record a goods receipt at one organisational node. A receipt is not an invoice and is not a payment.'),
  ('11111111-1111-4111-8111-111111111134', 'procurement.match_invoice', 'Match an invoice', 'shared', 'Link one goods receipt to one invoice at the same node. Matching does not change the invoice and does not post a journal.'),
  ('11111111-1111-4111-8111-111111111135', 'inventory.read', 'Read inventory', 'shared', 'Read stock items, stock locations, movements, and counts at one organisational node.'),
  ('11111111-1111-4111-8111-111111111136', 'inventory.manage', 'Manage stock records', 'shared', 'Record a stock item or a stock location at one organisational node. A stock location is not an organisational node.'),
  ('11111111-1111-4111-8111-111111111137', 'inventory.move', 'Move stock', 'shared', 'Record a transfer or an issue at one organisational node. The movement keeps its history.'),
  ('11111111-1111-4111-8111-111111111138', 'inventory.adjust', 'Adjust stock', 'shared', 'Record an adjustment with a reason at one organisational node. An adjustment is not a count.'),
  ('11111111-1111-4111-8111-111111111139', 'inventory.count', 'Count stock', 'shared', 'Record a counted quantity at one organisational node. A count does not change stock on hand.'),
  ('11111111-1111-4111-8111-111111111140', 'asset.read', 'Read assets', 'shared', 'Read the shared asset register at one organisational node.'),
  ('11111111-1111-4111-8111-111111111141', 'asset.register', 'Register an asset', 'shared', 'Register an asset at one organisational node. An asset is not a stock item and registration does not post a journal.');

CREATE TABLE procurement_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, name)
);

COMMENT ON TABLE procurement_suppliers IS
  'A supplier at one organisational node. Recording a supplier does not create an order or a payment.';

CREATE TABLE inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, name)
);

COMMENT ON TABLE inventory_items IS
  'A stock item at one organisational node. An item is not an asset and is not a ledger account.';

CREATE TABLE inventory_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, name)
);

COMMENT ON TABLE inventory_locations IS
  'A stock location at one organisational node. It is not a second organisational tree.';

CREATE TABLE procurement_requisitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  item_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id)
);

COMMENT ON TABLE procurement_requisitions IS
  'A request for a stock item. A requisition is not an order, a receipt, or a journal.';

CREATE TABLE procurement_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  requisition_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  item_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, requisition_id),
  FOREIGN KEY (tenant_id, requisition_id) REFERENCES procurement_requisitions (tenant_id, id),
  FOREIGN KEY (tenant_id, supplier_id) REFERENCES procurement_suppliers (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id)
);

COMMENT ON TABLE procurement_orders IS
  'One order for one requisition. An order is not a receipt and does not change stock.';

CREATE TABLE procurement_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  location_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, order_id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES procurement_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES inventory_locations (tenant_id, id)
);

COMMENT ON TABLE procurement_receipts IS
  'One goods receipt for one order. A second receipt of the same order is refused. A receipt is not an invoice, a payment, or a journal.';

COMMENT ON COLUMN procurement_receipts.posting_transaction IS
  'Identifies the transaction that received the goods. It is not a procurement permission.';

CREATE TABLE inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  item_id uuid NOT NULL,
  movement_kind text NOT NULL CHECK (movement_kind IN ('receipt', 'transfer', 'issue', 'adjustment')),
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  source_location_id uuid,
  destination_location_id uuid,
  receipt_id uuid,
  reason text NOT NULL DEFAULT '',
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (movement_kind = 'receipt' AND source_location_id IS NULL AND destination_location_id IS NOT NULL AND receipt_id IS NOT NULL)
    OR (movement_kind = 'transfer' AND source_location_id IS NOT NULL AND destination_location_id IS NOT NULL AND source_location_id <> destination_location_id AND receipt_id IS NULL)
    OR (movement_kind = 'issue' AND source_location_id IS NOT NULL AND destination_location_id IS NULL AND receipt_id IS NULL AND length(btrim(reason)) > 0)
    OR (movement_kind = 'adjustment' AND receipt_id IS NULL AND length(btrim(reason)) > 0 AND (source_location_id IS NULL) <> (destination_location_id IS NULL))
  ),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id),
  FOREIGN KEY (tenant_id, source_location_id) REFERENCES inventory_locations (tenant_id, id),
  FOREIGN KEY (tenant_id, destination_location_id) REFERENCES inventory_locations (tenant_id, id),
  FOREIGN KEY (tenant_id, receipt_id) REFERENCES procurement_receipts (tenant_id, id)
);

COMMENT ON TABLE inventory_movements IS
  'One stock movement. Source and destination are recorded when the kind has them. A movement is not deleted and does not post a journal.';

CREATE TABLE inventory_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  item_id uuid NOT NULL,
  location_id uuid NOT NULL,
  counted_quantity numeric(20, 4) NOT NULL CHECK (counted_quantity >= 0),
  on_hand_quantity numeric(20, 4) NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES inventory_locations (tenant_id, id)
);

COMMENT ON TABLE inventory_counts IS
  'A counted quantity beside the stock then on hand. Recording a count does not insert a movement.';

CREATE TABLE procurement_invoice_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  receipt_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, receipt_id, invoice_id),
  FOREIGN KEY (tenant_id, receipt_id) REFERENCES procurement_receipts (tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES finance_invoices (tenant_id, id)
);

COMMENT ON TABLE procurement_invoice_matches IS
  'A link from one goods receipt to one invoice at the same node. The link does not change the invoice, create a payment, or post a journal.';

CREATE TABLE assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  asset_owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  cost_journal_id uuid,
  evidence_object_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, cost_journal_id) REFERENCES finance_journals (tenant_id, id)
);

COMMENT ON TABLE assets IS
  'One asset at one organisational node. The owner, the location, the cost journal, and the evidence id are references. Registration does not move stock and does not post a journal. evidence_object_id is not proof of stored bytes.';

CREATE TABLE procurement_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX procurement_permission_grants_one_active
  ON procurement_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE TABLE inventory_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX inventory_permission_grants_one_active
  ON inventory_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE TABLE asset_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX asset_permission_grants_one_active
  ON asset_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX procurement_suppliers_tenant_idx ON procurement_suppliers (tenant_id, scope_id);
CREATE INDEX inventory_items_tenant_idx ON inventory_items (tenant_id, scope_id);
CREATE INDEX inventory_locations_tenant_idx ON inventory_locations (tenant_id, scope_id);
CREATE INDEX procurement_requisitions_tenant_idx ON procurement_requisitions (tenant_id, scope_id);
CREATE INDEX procurement_orders_tenant_idx ON procurement_orders (tenant_id, scope_id);
CREATE INDEX procurement_receipts_tenant_idx ON procurement_receipts (tenant_id, scope_id);
CREATE INDEX inventory_movements_tenant_idx ON inventory_movements (tenant_id, item_id);
CREATE INDEX inventory_counts_tenant_idx ON inventory_counts (tenant_id, scope_id);
CREATE INDEX procurement_invoice_matches_tenant_idx ON procurement_invoice_matches (tenant_id, scope_id);
CREATE INDEX assets_tenant_idx ON assets (tenant_id, scope_id);
CREATE INDEX procurement_permission_grants_tenant_idx ON procurement_permission_grants (tenant_id, actor_user_account_id);
CREATE INDEX inventory_permission_grants_tenant_idx ON inventory_permission_grants (tenant_id, actor_user_account_id);
CREATE INDEX asset_permission_grants_tenant_idx ON asset_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_supply_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT CASE
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'procurement.%' THEN EXISTS (
      SELECT 1
      FROM public.procurement_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
    )
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'inventory.%' THEN EXISTS (
      SELECT 1
      FROM public.inventory_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
    )
    WHEN current_actor_holds_supply_permission.permission_code LIKE 'asset.%' THEN EXISTS (
      SELECT 1
      FROM public.asset_permission_grants AS access_grant
      JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.actor_user_account_id = bomi.current_user_account_id()
        AND permission.code = current_actor_holds_supply_permission.permission_code
        AND access_grant.scope_type = current_actor_holds_supply_permission.scope_type
        AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_supply_permission.scope_id
        AND access_grant.status = 'active'
    )
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION bomi.supply_reference_scope(reference_kind text, reference_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a supply reference is read by its trigger' USING ERRCODE = '42501';
  END IF;
  IF reference_kind = 'supplier' THEN
    RETURN QUERY
    SELECT supplier.scope_type, supplier.scope_id
    FROM public.procurement_suppliers AS supplier
    WHERE supplier.tenant_id = bomi.current_tenant_id() AND supplier.id = reference_id;
  ELSIF reference_kind = 'requisition' THEN
    RETURN QUERY
    SELECT requisition.scope_type, requisition.scope_id
    FROM public.procurement_requisitions AS requisition
    WHERE requisition.tenant_id = bomi.current_tenant_id() AND requisition.id = reference_id;
  ELSIF reference_kind = 'item' THEN
    RETURN QUERY
    SELECT item.scope_type, item.scope_id
    FROM public.inventory_items AS item
    WHERE item.tenant_id = bomi.current_tenant_id() AND item.id = reference_id;
  ELSIF reference_kind = 'location' THEN
    RETURN QUERY
    SELECT stock_location.scope_type, stock_location.scope_id
    FROM public.inventory_locations AS stock_location
    WHERE stock_location.tenant_id = bomi.current_tenant_id() AND stock_location.id = reference_id;
  ELSIF reference_kind = 'receipt' THEN
    RETURN QUERY
    SELECT receipt.scope_type, receipt.scope_id
    FROM public.procurement_receipts AS receipt
    WHERE receipt.tenant_id = bomi.current_tenant_id() AND receipt.id = reference_id;
  ELSIF reference_kind = 'journal' THEN
    RETURN QUERY
    SELECT journal.scope_type, journal.scope_id
    FROM public.finance_journals AS journal
    WHERE journal.tenant_id = bomi.current_tenant_id() AND journal.id = reference_id;
  ELSE
    RAISE EXCEPTION 'supply reference is not recognised' USING ERRCODE = '23514';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_goods_receipt(order_id uuid, location_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  order_scope_type text;
  order_scope_id uuid;
  order_item uuid;
  order_quantity numeric(20, 4);
  location_scope_type text;
  location_scope_id uuid;
  receipt_id uuid;
BEGIN
  SELECT purchase_order.scope_type, purchase_order.scope_id, purchase_order.item_id, purchase_order.quantity
  INTO order_scope_type, order_scope_id, order_item, order_quantity
  FROM public.procurement_orders AS purchase_order
  WHERE purchase_order.id = record_goods_receipt.order_id
    AND purchase_order.tenant_id = bomi.current_tenant_id();
  IF order_scope_type IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_supply_permission('procurement.receive', order_scope_type, order_scope_id)
  THEN
    RAISE EXCEPTION 'procurement access is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT stock_location.scope_type, stock_location.scope_id
  INTO location_scope_type, location_scope_id
  FROM public.inventory_locations AS stock_location
  WHERE stock_location.id = record_goods_receipt.location_id
    AND stock_location.tenant_id = bomi.current_tenant_id();
  IF location_scope_type IS NULL
     OR location_scope_type IS DISTINCT FROM order_scope_type
     OR location_scope_id IS DISTINCT FROM order_scope_id
  THEN
    RAISE EXCEPTION 'the stock location is not at this node' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.goods_receipt', 'open', true);
  INSERT INTO public.procurement_receipts (
    tenant_id, order_id, location_id, scope_type, scope_id, posting_transaction, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(),
    record_goods_receipt.order_id,
    record_goods_receipt.location_id,
    order_scope_type,
    order_scope_id,
    pg_catalog.txid_current(),
    bomi.current_user_account_id()
  ) RETURNING id INTO receipt_id;
  PERFORM pg_catalog.set_config('bomi.stock_move', 'open', true);
  INSERT INTO public.inventory_movements (
    tenant_id, item_id, movement_kind, quantity, destination_location_id, receipt_id, reason,
    scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(),
    order_item,
    'receipt',
    order_quantity,
    record_goods_receipt.location_id,
    receipt_id,
    'goods received',
    order_scope_type,
    order_scope_id,
    bomi.current_user_account_id()
  );
  PERFORM pg_catalog.set_config('bomi.goods_receipt', '', true);
  PERFORM pg_catalog.set_config('bomi.stock_move', '', true);
  RETURN receipt_id;
END
$$;

COMMENT ON FUNCTION bomi.record_goods_receipt(uuid, uuid) IS
  'Receives one order into one stock location at that order''s node. It writes one receipt and one receipt movement. It does not create an invoice, a payment, or a journal.';

CREATE OR REPLACE FUNCTION bomi.record_stock_movement(
  target_scope_type text,
  target_scope_id uuid,
  item_id uuid,
  movement_kind text,
  quantity numeric,
  source_location_id uuid,
  destination_location_id uuid,
  movement_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  movement_id uuid;
  required_permission text;
  item_scope_type text;
  item_scope_id uuid;
  source_scope_type text;
  source_scope_id uuid;
  destination_scope_type text;
  destination_scope_id uuid;
BEGIN
  IF movement_kind = 'receipt' THEN
    RAISE EXCEPTION 'a receipt is recorded with the goods received note' USING ERRCODE = '23514';
  ELSIF movement_kind IN ('transfer', 'issue') THEN
    required_permission := 'inventory.move';
  ELSIF movement_kind = 'adjustment' THEN
    required_permission := 'inventory.adjust';
  ELSE
    RAISE EXCEPTION 'stock movement is not recognised' USING ERRCODE = '23514';
  END IF;
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_supply_permission(required_permission, target_scope_type, target_scope_id)
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), target_scope_type, target_scope_id)
  THEN
    RAISE EXCEPTION 'inventory access is not granted' USING ERRCODE = '42501';
  END IF;
  SELECT item.scope_type, item.scope_id INTO item_scope_type, item_scope_id
  FROM public.inventory_items AS item
  WHERE item.id = record_stock_movement.item_id
    AND item.tenant_id = bomi.current_tenant_id();
  IF item_scope_type IS NULL
     OR item_scope_type IS DISTINCT FROM target_scope_type
     OR item_scope_id IS DISTINCT FROM target_scope_id
  THEN
    RAISE EXCEPTION 'the stock item is not at this node' USING ERRCODE = '23514';
  END IF;
  IF source_location_id IS NOT NULL THEN
    SELECT stock_location.scope_type, stock_location.scope_id INTO source_scope_type, source_scope_id
    FROM public.inventory_locations AS stock_location
    WHERE stock_location.id = source_location_id
      AND stock_location.tenant_id = bomi.current_tenant_id();
    IF source_scope_type IS NULL
       OR source_scope_type IS DISTINCT FROM target_scope_type
       OR source_scope_id IS DISTINCT FROM target_scope_id
    THEN
      RAISE EXCEPTION 'the stock location is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF destination_location_id IS NOT NULL THEN
    SELECT stock_location.scope_type, stock_location.scope_id INTO destination_scope_type, destination_scope_id
    FROM public.inventory_locations AS stock_location
    WHERE stock_location.id = destination_location_id
      AND stock_location.tenant_id = bomi.current_tenant_id();
    IF destination_scope_type IS NULL
       OR destination_scope_type IS DISTINCT FROM target_scope_type
       OR destination_scope_id IS DISTINCT FROM target_scope_id
    THEN
      RAISE EXCEPTION 'the stock location is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;
  PERFORM pg_catalog.set_config('bomi.stock_move', 'open', true);
  INSERT INTO public.inventory_movements (
    tenant_id, item_id, movement_kind, quantity, source_location_id, destination_location_id, reason,
    scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(),
    record_stock_movement.item_id,
    record_stock_movement.movement_kind,
    record_stock_movement.quantity,
    record_stock_movement.source_location_id,
    record_stock_movement.destination_location_id,
    COALESCE(record_stock_movement.movement_reason, ''),
    target_scope_type,
    target_scope_id,
    bomi.current_user_account_id()
  ) RETURNING id INTO movement_id;
  PERFORM pg_catalog.set_config('bomi.stock_move', '', true);
  RETURN movement_id;
END
$$;

COMMENT ON FUNCTION bomi.record_stock_movement(text, uuid, uuid, text, numeric, uuid, uuid, text) IS
  'Records one transfer, issue, or adjustment for the session actor at one node. A receipt uses bomi.record_goods_receipt. The movement does not post a journal.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_supply_permission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
BEGIN
  SELECT permission.code INTO permission_code
  FROM public.permissions AS permission
  WHERE permission.id = NEW.permission_id;
  IF TG_TABLE_NAME = 'procurement_permission_grants' AND permission_code NOT IN (
    'procurement.read', 'procurement.manage_suppliers', 'procurement.request',
    'procurement.order', 'procurement.receive', 'procurement.match_invoice'
  ) THEN
    RAISE EXCEPTION 'permission is outside procurement access' USING ERRCODE = '23514';
  ELSIF TG_TABLE_NAME = 'inventory_permission_grants' AND permission_code NOT IN (
    'inventory.read', 'inventory.manage', 'inventory.move', 'inventory.adjust', 'inventory.count'
  ) THEN
    RAISE EXCEPTION 'permission is outside inventory access' USING ERRCODE = '23514';
  ELSIF TG_TABLE_NAME = 'asset_permission_grants' AND permission_code NOT IN (
    'asset.read', 'asset.register'
  ) THEN
    RAISE EXCEPTION 'permission is outside asset access' USING ERRCODE = '23514';
  ELSIF TG_TABLE_NAME NOT IN (
    'procurement_permission_grants', 'inventory_permission_grants', 'asset_permission_grants'
  ) THEN
    RAISE EXCEPTION 'supply grant table is not recognised' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a supply permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_supply_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
  reference_scope_type text;
  reference_scope_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a supply record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'procurement_receipts' THEN
    IF pg_catalog.current_setting('bomi.goods_receipt', true) IS DISTINCT FROM 'open' THEN
      RAISE EXCEPTION 'goods are received through the receipt function' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'inventory_movements' THEN
    IF pg_catalog.current_setting('bomi.stock_move', true) IS DISTINCT FROM 'open' THEN
      RAISE EXCEPTION 'stock is moved through the stock function' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF current_user <> 'bomi_app' THEN
    RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'procurement_suppliers' THEN
    required_permission := 'procurement.manage_suppliers';
  ELSIF TG_TABLE_NAME = 'procurement_requisitions' THEN
    required_permission := 'procurement.request';
  ELSIF TG_TABLE_NAME = 'procurement_orders' THEN
    required_permission := 'procurement.order';
  ELSIF TG_TABLE_NAME = 'procurement_invoice_matches' THEN
    required_permission := 'procurement.match_invoice';
  ELSIF TG_TABLE_NAME = 'inventory_items' OR TG_TABLE_NAME = 'inventory_locations' THEN
    required_permission := 'inventory.manage';
  ELSIF TG_TABLE_NAME = 'inventory_counts' THEN
    required_permission := 'inventory.count';
  ELSIF TG_TABLE_NAME = 'assets' THEN
    required_permission := 'asset.register';
  ELSE
    RAISE EXCEPTION 'supply record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_supply_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'supply access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'procurement_requisitions' THEN
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('item', NEW.item_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the stock item is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'procurement_orders' THEN
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('requisition', NEW.requisition_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the requisition is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('supplier', NEW.supplier_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the supplier is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('item', NEW.item_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the stock item is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'procurement_invoice_matches' THEN
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('receipt', NEW.receipt_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the goods receipt is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT invoice.scope_type, invoice.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.finance_invoice_scope(NEW.invoice_id) AS invoice;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the invoice is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'inventory_counts' THEN
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('item', NEW.item_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the stock item is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.supply_reference_scope('location', NEW.location_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the stock location is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'assets' THEN
    IF NOT bomi.account_is_active_member(NEW.tenant_id, NEW.asset_owner_user_account_id) THEN
      RAISE EXCEPTION 'the asset owner is not an active member' USING ERRCODE = '23514';
    END IF;
    IF NEW.cost_journal_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
      FROM bomi.supply_reference_scope('journal', NEW.cost_journal_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the cost journal is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_count_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a stock count is recorded by its trigger' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'inventory_counts' THEN
    SELECT COALESCE(sum(
             CASE WHEN movement.destination_location_id = NEW.location_id THEN movement.quantity ELSE 0 END
           ), 0)
           - COALESCE(sum(
             CASE WHEN movement.source_location_id = NEW.location_id THEN movement.quantity ELSE 0 END
           ), 0)
    INTO NEW.on_hand_quantity
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.location_id
        OR movement.source_location_id = NEW.location_id
      );
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_stock_on_hand()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  on_hand numeric(20, 4);
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'stock on hand is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  IF NEW.source_location_id IS NOT NULL THEN
    SELECT COALESCE(sum(CASE WHEN movement.destination_location_id = NEW.source_location_id THEN movement.quantity ELSE 0 END), 0)
           - COALESCE(sum(CASE WHEN movement.source_location_id = NEW.source_location_id THEN movement.quantity ELSE 0 END), 0)
    INTO on_hand
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.source_location_id
        OR movement.source_location_id = NEW.source_location_id
      );
    IF on_hand < 0 THEN
      RAISE EXCEPTION 'stock on hand cannot be negative' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.destination_location_id IS NOT NULL THEN
    SELECT COALESCE(sum(CASE WHEN movement.destination_location_id = NEW.destination_location_id THEN movement.quantity ELSE 0 END), 0)
           - COALESCE(sum(CASE WHEN movement.source_location_id = NEW.destination_location_id THEN movement.quantity ELSE 0 END), 0)
    INTO on_hand
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.item_id = NEW.item_id
      AND (
        movement.destination_location_id = NEW.destination_location_id
        OR movement.source_location_id = NEW.destination_location_id
      );
    IF on_hand < 0 THEN
      RAISE EXCEPTION 'stock on hand cannot be negative' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_receipt_posts_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  movement_count integer;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a goods receipt is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COUNT(*) INTO movement_count
  FROM public.inventory_movements AS movement
  JOIN public.procurement_orders AS purchase_order
    ON purchase_order.tenant_id = NEW.tenant_id
   AND purchase_order.id = NEW.order_id
  WHERE movement.tenant_id = NEW.tenant_id
    AND movement.receipt_id = NEW.id
    AND movement.movement_kind = 'receipt'
    AND movement.item_id = purchase_order.item_id
    AND movement.quantity = purchase_order.quantity
    AND movement.destination_location_id = NEW.location_id;
  IF movement_count <> 1 THEN
    RAISE EXCEPTION 'a goods receipt must record the stock received' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_supply_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.supply_reference_scope(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_goods_receipt(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_stock_movement(text, uuid, uuid, text, numeric, uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_supply_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_supply_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_count_snapshot() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_stock_on_hand() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_receipt_posts_stock() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_supply_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.supply_reference_scope(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_goods_receipt(uuid, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_stock_movement(text, uuid, uuid, text, numeric, uuid, uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_supply_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_supply_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_count_snapshot() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_stock_on_hand() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_receipt_posts_stock() TO bomi_app;

CREATE TRIGGER procurement_suppliers_enforce BEFORE INSERT OR UPDATE OR DELETE ON procurement_suppliers
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER procurement_suppliers_owner BEFORE INSERT ON procurement_suppliers
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_suppliers_scope BEFORE INSERT ON procurement_suppliers
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_suppliers_audit AFTER INSERT OR UPDATE ON procurement_suppliers
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER inventory_items_enforce BEFORE INSERT OR UPDATE OR DELETE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER inventory_items_owner BEFORE INSERT ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER inventory_items_scope BEFORE INSERT ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER inventory_items_audit AFTER INSERT OR UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER inventory_locations_enforce BEFORE INSERT OR UPDATE OR DELETE ON inventory_locations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER inventory_locations_owner BEFORE INSERT ON inventory_locations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER inventory_locations_scope BEFORE INSERT ON inventory_locations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER inventory_locations_audit AFTER INSERT OR UPDATE ON inventory_locations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER procurement_requisitions_enforce BEFORE INSERT OR UPDATE OR DELETE ON procurement_requisitions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER procurement_requisitions_owner BEFORE INSERT ON procurement_requisitions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_requisitions_scope BEFORE INSERT ON procurement_requisitions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_requisitions_audit AFTER INSERT OR UPDATE ON procurement_requisitions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER procurement_orders_enforce BEFORE INSERT OR UPDATE OR DELETE ON procurement_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER procurement_orders_owner BEFORE INSERT ON procurement_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_orders_scope BEFORE INSERT ON procurement_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_orders_audit AFTER INSERT OR UPDATE ON procurement_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER procurement_receipts_enforce BEFORE INSERT OR UPDATE OR DELETE ON procurement_receipts
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER procurement_receipts_owner BEFORE INSERT ON procurement_receipts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_receipts_scope BEFORE INSERT ON procurement_receipts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_receipts_audit AFTER INSERT OR UPDATE ON procurement_receipts
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER procurement_receipts_must_stock
  AFTER INSERT ON procurement_receipts
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_receipt_posts_stock();

CREATE TRIGGER inventory_movements_enforce BEFORE INSERT OR UPDATE OR DELETE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER inventory_movements_owner BEFORE INSERT ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER inventory_movements_scope BEFORE INSERT ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER inventory_movements_audit AFTER INSERT OR UPDATE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER inventory_movements_cannot_go_negative
  AFTER INSERT ON inventory_movements
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_stock_on_hand();

CREATE TRIGGER inventory_counts_enforce BEFORE INSERT OR UPDATE OR DELETE ON inventory_counts
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER inventory_counts_snapshot BEFORE INSERT ON inventory_counts
  FOR EACH ROW EXECUTE FUNCTION bomi.record_count_snapshot();
CREATE TRIGGER inventory_counts_owner BEFORE INSERT ON inventory_counts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER inventory_counts_scope BEFORE INSERT ON inventory_counts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER inventory_counts_audit AFTER INSERT OR UPDATE ON inventory_counts
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER procurement_invoice_matches_enforce BEFORE INSERT OR UPDATE OR DELETE ON procurement_invoice_matches
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER procurement_invoice_matches_owner BEFORE INSERT ON procurement_invoice_matches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_invoice_matches_scope BEFORE INSERT ON procurement_invoice_matches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_invoice_matches_audit AFTER INSERT OR UPDATE ON procurement_invoice_matches
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER assets_enforce BEFORE INSERT OR UPDATE OR DELETE ON assets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_supply_write();
CREATE TRIGGER assets_owner BEFORE INSERT ON assets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER assets_scope BEFORE INSERT ON assets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER assets_audit AFTER INSERT OR UPDATE ON assets
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER procurement_permission_grants_administer BEFORE INSERT OR UPDATE ON procurement_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER procurement_permission_grants_owner BEFORE INSERT OR UPDATE ON procurement_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER procurement_permission_grants_scope BEFORE INSERT OR UPDATE ON procurement_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER procurement_permission_grants_permission BEFORE INSERT OR UPDATE ON procurement_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_supply_permission();
CREATE TRIGGER procurement_permission_grants_audit AFTER INSERT OR UPDATE ON procurement_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER inventory_permission_grants_administer BEFORE INSERT OR UPDATE ON inventory_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER inventory_permission_grants_owner BEFORE INSERT OR UPDATE ON inventory_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER inventory_permission_grants_scope BEFORE INSERT OR UPDATE ON inventory_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER inventory_permission_grants_permission BEFORE INSERT OR UPDATE ON inventory_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_supply_permission();
CREATE TRIGGER inventory_permission_grants_audit AFTER INSERT OR UPDATE ON inventory_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER asset_permission_grants_administer BEFORE INSERT OR UPDATE ON asset_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER asset_permission_grants_owner BEFORE INSERT OR UPDATE ON asset_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER asset_permission_grants_scope BEFORE INSERT OR UPDATE ON asset_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER asset_permission_grants_permission BEFORE INSERT OR UPDATE ON asset_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_supply_permission();
CREATE TRIGGER asset_permission_grants_audit AFTER INSERT OR UPDATE ON asset_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
