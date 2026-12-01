-- BOMI-IMPL-009 reusable Food & Beverage operation.
-- Recipes, production, service, dispatch, returns, and waste are separate records.
-- Production consumes stock through bomi.record_stock_movement. It does not keep a second stock book.
-- A service settlement posts one journal through bomi.record_posted_journal. It does not keep a second ledger.
-- A service order is not a settlement. A return does not change the order and does not restock.
-- D Sams configuration is not in this file. Hospitality and Construction are not built here.
-- A cross-industry write on a service order checks bomi.current_actor_may_cross_module on this table.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111142', 'food_and_beverage.read', 'Read food and beverage', 'food_and_beverage', 'Read products, recipes, production, service, dispatch, returns, and waste at one organisational node.'),
  ('11111111-1111-4111-8111-111111111143', 'food_and_beverage.manage_catalogue', 'Manage the food catalogue', 'food_and_beverage', 'Record a product, a recipe, or a menu at one organisational node. A catalogue row does not move stock and does not post a journal.'),
  ('11111111-1111-4111-8111-111111111144', 'food_and_beverage.record_service', 'Record food service', 'food_and_beverage', 'Record a service order at one organisational node. The order is the kitchen ticket. It is not a settlement and it does not move stock.'),
  ('11111111-1111-4111-8111-111111111145', 'food_and_beverage.record_dispatch', 'Record food dispatch', 'food_and_beverage', 'Record a dispatch of one service order. A dispatch does not change the order and does not post a journal.'),
  ('11111111-1111-4111-8111-111111111146', 'food_and_beverage.record_return', 'Record a food return', 'food_and_beverage', 'Record a return of one service order. A return does not change the order, restock, or post a journal.'),
  ('11111111-1111-4111-8111-111111111147', 'food_and_beverage.record_waste', 'Record food waste', 'food_and_beverage', 'Record waste at one organisational node. Waste is an inventory issue. It does not post a journal.');

CREATE TABLE fb_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  inventory_item_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, name),
  FOREIGN KEY (tenant_id, inventory_item_id) REFERENCES inventory_items (tenant_id, id)
);

COMMENT ON TABLE fb_products IS
  'A food product at one organisational node. It is not a second stock item. inventory_item_id points at the shared stock item when the product is made or sold from stock.';

CREATE TABLE fb_recipe_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  product_id uuid NOT NULL,
  item_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_id, item_id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES fb_products (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id)
);

COMMENT ON TABLE fb_recipe_lines IS
  'One ingredient quantity for one product. Recording a line does not move stock.';

CREATE TABLE fb_menus (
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

COMMENT ON TABLE fb_menus IS
  'A named set of products at one node. A menu does not set a price and does not post a journal.';

CREATE TABLE fb_menu_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  menu_id uuid NOT NULL,
  product_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, menu_id, product_id),
  FOREIGN KEY (tenant_id, menu_id) REFERENCES fb_menus (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES fb_products (tenant_id, id)
);

ALTER TABLE inventory_movements
  ADD CONSTRAINT inventory_movements_tenant_id_key UNIQUE (tenant_id, id);

ALTER TABLE inventory_movements
  ADD COLUMN cause_kind text NOT NULL,
  ADD COLUMN cause_id uuid NOT NULL,
  ADD COLUMN cause_transaction bigint NOT NULL,
  ADD CONSTRAINT inventory_movements_cause_kind_check CHECK (
    cause_kind IN (
      'receipt', 'transfer', 'issue', 'adjustment',
      'fb_production_consumption', 'fb_production_yield', 'fb_waste'
    )
  );

COMMENT ON COLUMN inventory_movements.cause_kind IS
  'The operational event that created this movement. A later row cannot change it, and one movement cannot be claimed by a second event.';
COMMENT ON COLUMN inventory_movements.cause_id IS
  'The receipt, this movement, the production batch, or the waste record that created it. The database writes this value. A caller-supplied id is not authority.';
COMMENT ON COLUMN inventory_movements.cause_transaction IS
  'The transaction that created the movement and its operational event together.';

-- One requisition can have more than one order. Their quantities cannot exceed the requisition.
ALTER TABLE procurement_orders
  DROP CONSTRAINT procurement_orders_tenant_id_requisition_id_key;

COMMENT ON TABLE procurement_orders IS
  'An order for part or all of one requisition. The sum of order quantities cannot exceed the requisition quantity. An order is not a receipt and does not change stock. An order without a requisition is refused.';

CREATE TABLE fb_production_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  product_id uuid NOT NULL,
  location_id uuid NOT NULL,
  yield_quantity numeric(20, 4) NOT NULL CHECK (yield_quantity > 0),
  output_movement_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, output_movement_id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES fb_products (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES inventory_locations (tenant_id, id),
  FOREIGN KEY (tenant_id, output_movement_id) REFERENCES inventory_movements (tenant_id, id)
);

COMMENT ON TABLE fb_production_batches IS
  'One production batch. Ingredient issues and the yield adjustment are shared stock movements. A batch does not post a journal.';

CREATE TABLE fb_production_consumptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  batch_id uuid NOT NULL,
  item_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  movement_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, movement_id),
  FOREIGN KEY (tenant_id, batch_id) REFERENCES fb_production_batches (tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id),
  FOREIGN KEY (tenant_id, movement_id) REFERENCES inventory_movements (tenant_id, id)
);

CREATE TABLE fb_service_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  counterparty_module text CHECK (counterparty_module IN ('hospitality', 'construction')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  evidence_object_id uuid,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE fb_service_orders IS
  'A restaurant, catering, or kitchen ticket. It is not a settlement, a dispatch, or a return. evidence_object_id is a reference, not proof of stored bytes. counterparty_module requires a cross-module write grant.';

CREATE TABLE fb_service_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, order_id) REFERENCES fb_service_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES fb_products (tenant_id, id)
);

CREATE TABLE fb_service_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  journal_id uuid NOT NULL,
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id),
  UNIQUE (tenant_id, journal_id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES fb_service_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, journal_id) REFERENCES finance_journals (tenant_id, id)
);

COMMENT ON TABLE fb_service_settlements IS
  'One settlement for one service order. It names the shared journal. It does not change the order and does not move stock.';

CREATE TABLE fb_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES fb_service_orders (tenant_id, id)
);

COMMENT ON TABLE fb_dispatches IS
  'One dispatch of one service order. It does not change the order and does not post a journal.';

CREATE TABLE fb_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES fb_service_orders (tenant_id, id)
);

COMMENT ON TABLE fb_returns IS
  'One return of one service order. It does not change the order, restock, or post a reversing journal.';

CREATE TABLE fb_waste_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  item_id uuid NOT NULL,
  location_id uuid NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  movement_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, movement_id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES inventory_items (tenant_id, id),
  FOREIGN KEY (tenant_id, location_id) REFERENCES inventory_locations (tenant_id, id),
  FOREIGN KEY (tenant_id, movement_id) REFERENCES inventory_movements (tenant_id, id)
);

COMMENT ON TABLE fb_waste_records IS
  'Waste recorded as one shared inventory issue. It does not post a journal.';

CREATE TABLE fb_permission_grants (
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

CREATE UNIQUE INDEX fb_permission_grants_one_active
  ON fb_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX fb_products_tenant_idx ON fb_products (tenant_id, scope_id);
CREATE INDEX fb_recipe_lines_tenant_idx ON fb_recipe_lines (tenant_id, product_id);
CREATE INDEX fb_menus_tenant_idx ON fb_menus (tenant_id, scope_id);
CREATE INDEX fb_menu_products_tenant_idx ON fb_menu_products (tenant_id, menu_id);
CREATE INDEX fb_production_batches_tenant_idx ON fb_production_batches (tenant_id, scope_id);
CREATE INDEX fb_production_consumptions_tenant_idx ON fb_production_consumptions (tenant_id, batch_id);
CREATE INDEX fb_service_orders_tenant_idx ON fb_service_orders (tenant_id, scope_id);
CREATE INDEX fb_service_lines_tenant_idx ON fb_service_lines (tenant_id, order_id);
CREATE INDEX fb_service_settlements_tenant_idx ON fb_service_settlements (tenant_id, scope_id);
CREATE INDEX fb_dispatches_tenant_idx ON fb_dispatches (tenant_id, scope_id);
CREATE INDEX fb_returns_tenant_idx ON fb_returns (tenant_id, scope_id);
CREATE INDEX fb_waste_records_tenant_idx ON fb_waste_records (tenant_id, scope_id);
CREATE INDEX fb_permission_grants_tenant_idx ON fb_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_fb_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fb_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_fb_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_fb_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_fb_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

CREATE OR REPLACE FUNCTION bomi.fb_product_scope(product_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid, inventory_item_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a food product is read by its trigger' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT product.scope_type, product.scope_id, product.inventory_item_id
  FROM public.fb_products AS product
  WHERE product.tenant_id = bomi.current_tenant_id()
    AND product.id = fb_product_scope.product_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.fb_menu_scope(menu_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a menu is read by its trigger' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT menu.scope_type, menu.scope_id
  FROM public.fb_menus AS menu
  WHERE menu.tenant_id = bomi.current_tenant_id()
    AND menu.id = fb_menu_scope.menu_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.fb_order_scope(order_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a service order is read by its trigger' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT service_order.scope_type, service_order.scope_id
  FROM public.fb_service_orders AS service_order
  WHERE service_order.tenant_id = bomi.current_tenant_id()
    AND service_order.id = fb_order_scope.order_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_fb_production(
  product_id uuid,
  location_id uuid,
  yield_quantity numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  product_scope_type text;
  product_scope_id uuid;
  output_item uuid;
  location_scope_type text;
  location_scope_id uuid;
  ingredient record;
  ingredient_count integer := 0;
  ingredient_items uuid[] := ARRAY[]::uuid[];
  ingredient_quantities numeric[] := ARRAY[]::numeric[];
  ingredient_movements uuid[] := ARRAY[]::uuid[];
  batch_id uuid := gen_random_uuid();
  output_movement uuid;
  index integer;
BEGIN
  SELECT product.scope_type, product.scope_id, product.inventory_item_id
  INTO product_scope_type, product_scope_id, output_item
  FROM public.fb_products AS product
  WHERE product.id = record_fb_production.product_id
    AND product.tenant_id = bomi.current_tenant_id();
  IF product_scope_type IS NULL
     OR output_item IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('food_and_beverage', product_scope_type, product_scope_id)
     OR NOT bomi.current_actor_holds_fb_permission('food_and_beverage.manage_production', product_scope_type, product_scope_id)
  THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF yield_quantity IS NULL OR yield_quantity <= 0 THEN
    RAISE EXCEPTION 'a production yield must be positive' USING ERRCODE = '23514';
  END IF;
  SELECT stock_location.scope_type, stock_location.scope_id
  INTO location_scope_type, location_scope_id
  FROM public.inventory_locations AS stock_location
  WHERE stock_location.id = record_fb_production.location_id
    AND stock_location.tenant_id = bomi.current_tenant_id();
  IF location_scope_type IS NULL
     OR location_scope_type IS DISTINCT FROM product_scope_type
     OR location_scope_id IS DISTINCT FROM product_scope_id
  THEN
    RAISE EXCEPTION 'the stock location is not at this node' USING ERRCODE = '23514';
  END IF;
  FOR ingredient IN
    SELECT line.item_id, line.quantity
    FROM public.fb_recipe_lines AS line
    WHERE line.tenant_id = bomi.current_tenant_id()
      AND line.product_id = record_fb_production.product_id
  LOOP
    ingredient_count := ingredient_count + 1;
    ingredient_items := array_append(ingredient_items, ingredient.item_id);
    ingredient_quantities := array_append(ingredient_quantities, ingredient.quantity);
    PERFORM pg_catalog.set_config('bomi.movement_cause_kind', 'fb_production_consumption', true);
    PERFORM pg_catalog.set_config('bomi.movement_cause_id', batch_id::text, true);
    ingredient_movements := array_append(ingredient_movements, bomi.record_stock_movement(
      product_scope_type,
      product_scope_id,
      ingredient.item_id,
      'issue',
      ingredient.quantity,
      record_fb_production.location_id,
      NULL,
      'production consumption'
    ));
    PERFORM pg_catalog.set_config('bomi.movement_cause_kind', '', true);
    PERFORM pg_catalog.set_config('bomi.movement_cause_id', '', true);
  END LOOP;
  IF ingredient_count < 1 THEN
    RAISE EXCEPTION 'a recipe has no ingredients' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.movement_cause_kind', 'fb_production_yield', true);
  PERFORM pg_catalog.set_config('bomi.movement_cause_id', batch_id::text, true);
  output_movement := bomi.record_stock_movement(
    product_scope_type,
    product_scope_id,
    output_item,
    'adjustment',
    yield_quantity,
    NULL,
    record_fb_production.location_id,
    'production yield'
  );
  PERFORM pg_catalog.set_config('bomi.movement_cause_kind', '', true);
  PERFORM pg_catalog.set_config('bomi.movement_cause_id', '', true);
  PERFORM pg_catalog.set_config('bomi.fb_record', 'open', true);
  INSERT INTO public.fb_production_batches (
    id, tenant_id, product_id, location_id, yield_quantity, output_movement_id, scope_type, scope_id,
    posting_transaction, owner_user_account_id
  ) VALUES (
    batch_id,
    bomi.current_tenant_id(),
    record_fb_production.product_id,
    record_fb_production.location_id,
    yield_quantity,
    output_movement,
    product_scope_type,
    product_scope_id,
    pg_catalog.txid_current(),
    bomi.current_user_account_id()
  ) RETURNING id INTO batch_id;
  FOR index IN 1..ingredient_count LOOP
    INSERT INTO public.fb_production_consumptions (
      tenant_id, batch_id, item_id, quantity, movement_id, scope_type, scope_id, owner_user_account_id
    ) VALUES (
      bomi.current_tenant_id(),
      batch_id,
      ingredient_items[index],
      ingredient_quantities[index],
      ingredient_movements[index],
      product_scope_type,
      product_scope_id,
      bomi.current_user_account_id()
    );
  END LOOP;
  PERFORM pg_catalog.set_config('bomi.fb_record', '', true);
  RETURN batch_id;
END
$$;

COMMENT ON FUNCTION bomi.record_fb_production(uuid, uuid, numeric) IS
  'Produces one batch. It issues the recipe quantities and adjusts in the yield. It uses the shared stock functions and does not post a journal.';

CREATE OR REPLACE FUNCTION bomi.record_fb_waste(
  target_scope_type text,
  target_scope_id uuid,
  item_id uuid,
  location_id uuid,
  quantity numeric,
  waste_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  waste_id uuid := gen_random_uuid();
  issued_movement uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('food_and_beverage', target_scope_type, target_scope_id)
     OR NOT bomi.current_actor_holds_fb_permission('food_and_beverage.record_waste', target_scope_type, target_scope_id)
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), target_scope_type, target_scope_id)
  THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF waste_reason IS NULL OR length(btrim(waste_reason)) = 0 OR quantity IS NULL OR quantity <= 0 THEN
    RAISE EXCEPTION 'waste needs a quantity and a reason' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.movement_cause_kind', 'fb_waste', true);
  PERFORM pg_catalog.set_config('bomi.movement_cause_id', waste_id::text, true);
  issued_movement := bomi.record_stock_movement(
    target_scope_type,
    target_scope_id,
    item_id,
    'issue',
    quantity,
    location_id,
    NULL,
    waste_reason
  );
  PERFORM pg_catalog.set_config('bomi.movement_cause_kind', '', true);
  PERFORM pg_catalog.set_config('bomi.movement_cause_id', '', true);
  PERFORM pg_catalog.set_config('bomi.fb_record', 'open', true);
  INSERT INTO public.fb_waste_records (
    id, tenant_id, item_id, location_id, quantity, reason, movement_id, scope_type, scope_id,
    posting_transaction, owner_user_account_id
  ) VALUES (
    waste_id,
    bomi.current_tenant_id(),
    item_id,
    location_id,
    quantity,
    waste_reason,
    issued_movement,
    target_scope_type,
    target_scope_id,
    pg_catalog.txid_current(),
    bomi.current_user_account_id()
  );
  PERFORM pg_catalog.set_config('bomi.fb_record', '', true);
  RETURN waste_id;
END
$$;

COMMENT ON FUNCTION bomi.record_fb_waste(text, uuid, uuid, uuid, numeric, text) IS
  'Records waste as one shared inventory issue. It does not post a journal.';

CREATE OR REPLACE FUNCTION bomi.settle_fb_service(
  order_id uuid,
  target_currency text,
  lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  order_scope_type text;
  order_scope_id uuid;
  order_amount numeric(20, 4);
  order_currency text;
  counterparty text;
  posted_journal uuid;
  debit_total numeric(20, 4);
  settlement_id uuid;
BEGIN
  SELECT service_order.scope_type, service_order.scope_id, service_order.amount, service_order.currency_code, service_order.counterparty_module
  INTO order_scope_type, order_scope_id, order_amount, order_currency, counterparty
  FROM public.fb_service_orders AS service_order
  WHERE service_order.id = settle_fb_service.order_id
    AND service_order.tenant_id = bomi.current_tenant_id();
  IF order_scope_type IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('food_and_beverage', order_scope_type, order_scope_id)
     OR NOT bomi.current_actor_holds_fb_permission('food_and_beverage.record_service', order_scope_type, order_scope_id)
  THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF counterparty IS NOT NULL AND NOT bomi.current_actor_may_cross_module(
    'food_and_beverage', counterparty, 'write', order_scope_type, order_scope_id
  ) THEN
    RAISE EXCEPTION 'module access is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_currency IS DISTINCT FROM order_currency THEN
    RAISE EXCEPTION 'a service settlement must match the order' USING ERRCODE = '23514';
  END IF;
  posted_journal := bomi.record_posted_journal(order_scope_type, order_scope_id, target_currency, lines);
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  WHERE line.tenant_id = bomi.current_tenant_id()
    AND line.journal_id = posted_journal;
  IF debit_total <> order_amount THEN
    RAISE EXCEPTION 'a service settlement must match the order' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.fb_record', 'open', true);
  INSERT INTO public.fb_service_settlements (
    tenant_id, order_id, journal_id, amount, scope_type, scope_id, posting_transaction, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(),
    settle_fb_service.order_id,
    posted_journal,
    order_amount,
    order_scope_type,
    order_scope_id,
    pg_catalog.txid_current(),
    bomi.current_user_account_id()
  ) RETURNING id INTO settlement_id;
  PERFORM pg_catalog.set_config('bomi.fb_record', '', true);
  RETURN settlement_id;
END
$$;

COMMENT ON FUNCTION bomi.settle_fb_service(uuid, text, jsonb) IS
  'Posts one shared journal for one service order when the debit total equals the order amount. It does not change the order and does not move stock.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_fb_permission()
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
  IF permission_code NOT IN (
    'food_and_beverage.read',
    'food_and_beverage.manage_catalogue',
    'food_and_beverage.manage_production',
    'food_and_beverage.record_service',
    'food_and_beverage.record_dispatch',
    'food_and_beverage.record_return',
    'food_and_beverage.record_waste'
  ) THEN
    RAISE EXCEPTION 'permission is outside food and beverage access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a food permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_fb_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
  reference_scope_type text;
  reference_scope_id uuid;
  reference_item uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a food record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a food record cannot be changed' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME IN ('fb_production_batches', 'fb_production_consumptions', 'fb_service_settlements', 'fb_waste_records') THEN
    IF pg_catalog.current_setting('bomi.fb_record', true) IS DISTINCT FROM 'open' THEN
      RAISE EXCEPTION 'food production is recorded through the food function' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF current_user <> 'bomi_app' THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.module_is_active('food_and_beverage', NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'food and beverage is not active at this node' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME IN ('fb_products', 'fb_recipe_lines', 'fb_menus', 'fb_menu_products') THEN
    required_permission := 'food_and_beverage.manage_catalogue';
  ELSIF TG_TABLE_NAME IN ('fb_service_orders', 'fb_service_lines') THEN
    required_permission := 'food_and_beverage.record_service';
  ELSIF TG_TABLE_NAME = 'fb_dispatches' THEN
    required_permission := 'food_and_beverage.record_dispatch';
  ELSIF TG_TABLE_NAME = 'fb_returns' THEN
    required_permission := 'food_and_beverage.record_return';
  ELSE
    RAISE EXCEPTION 'food record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_fb_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'food and beverage access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'fb_products' THEN
    IF NEW.inventory_item_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id INTO reference_scope_type, reference_scope_id
      FROM bomi.supply_reference_scope('item', NEW.inventory_item_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the stock item is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'fb_recipe_lines' THEN
    SELECT reference.scope_type, reference.scope_id, reference.inventory_item_id
    INTO reference_scope_type, reference_scope_id, reference_item
    FROM bomi.fb_product_scope(NEW.product_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the product is not at this node' USING ERRCODE = '23514';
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

  IF TG_TABLE_NAME = 'fb_menu_products' THEN
    SELECT menu.scope_type, menu.scope_id INTO reference_scope_type, reference_scope_id
    FROM bomi.fb_menu_scope(NEW.menu_id) AS menu;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the menu is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id, reference.inventory_item_id
    INTO reference_scope_type, reference_scope_id, reference_item
    FROM bomi.fb_product_scope(NEW.product_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the product is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'fb_service_orders' THEN
    IF NEW.counterparty_module IS NOT NULL THEN
      IF NOT bomi.current_actor_may_cross_module(
        'food_and_beverage', NEW.counterparty_module, 'write', NEW.scope_type, NEW.scope_id
      ) THEN
        RAISE EXCEPTION 'module access is not granted' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'fb_service_lines' THEN
    SELECT service_order.scope_type, service_order.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.fb_order_scope(NEW.order_id) AS service_order;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the service order is not at this node' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id, reference.inventory_item_id
    INTO reference_scope_type, reference_scope_id, reference_item
    FROM bomi.fb_product_scope(NEW.product_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the product is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'fb_dispatches' OR TG_TABLE_NAME = 'fb_returns' THEN
    SELECT service_order.scope_type, service_order.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.fb_order_scope(NEW.order_id) AS service_order;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the service order is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_fb_production_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  consumption_count integer;
  yield_matches boolean;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a production batch is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COUNT(*) INTO consumption_count
  FROM public.fb_production_consumptions AS consumption
  JOIN public.inventory_movements AS movement
    ON movement.tenant_id = consumption.tenant_id AND movement.id = consumption.movement_id
  WHERE consumption.tenant_id = NEW.tenant_id
    AND consumption.batch_id = NEW.id
    AND movement.movement_kind = 'issue'
    AND movement.cause_kind = 'fb_production_consumption'
    AND movement.cause_id = NEW.id
    AND movement.cause_transaction = NEW.posting_transaction
    AND movement.scope_type = NEW.scope_type
    AND movement.scope_id = NEW.scope_id
    AND movement.item_id = consumption.item_id
    AND movement.quantity = consumption.quantity
    AND movement.source_location_id = NEW.location_id;
  SELECT EXISTS (
    SELECT 1
    FROM public.inventory_movements AS movement
    JOIN public.fb_products AS product
      ON product.tenant_id = NEW.tenant_id AND product.id = NEW.product_id
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.id = NEW.output_movement_id
      AND movement.movement_kind = 'adjustment'
      AND movement.cause_kind = 'fb_production_yield'
      AND movement.cause_id = NEW.id
      AND movement.cause_transaction = NEW.posting_transaction
      AND movement.scope_type = NEW.scope_type
      AND movement.scope_id = NEW.scope_id
      AND movement.item_id = product.inventory_item_id
      AND movement.quantity = NEW.yield_quantity
      AND movement.destination_location_id = NEW.location_id
      AND movement.source_location_id IS NULL
  ) INTO yield_matches;
  IF consumption_count < 1 OR NOT yield_matches THEN
    RAISE EXCEPTION 'a production batch must record its stock' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_fb_waste_stock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a waste record is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id
      AND movement.id = NEW.movement_id
      AND movement.movement_kind = 'issue'
      AND movement.cause_kind = 'fb_waste'
      AND movement.cause_id = NEW.id
      AND movement.cause_transaction = NEW.posting_transaction
      AND movement.scope_type = NEW.scope_type
      AND movement.scope_id = NEW.scope_id
      AND movement.item_id = NEW.item_id
      AND movement.quantity = NEW.quantity
      AND movement.source_location_id = NEW.location_id
  ) THEN
    RAISE EXCEPTION 'waste must record the stock issued' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_fb_settlement_journal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  debit_total numeric(20, 4);
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a service settlement is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  JOIN public.finance_journals AS journal
    ON journal.tenant_id = line.tenant_id AND journal.id = line.journal_id
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.journal_id
    AND journal.scope_type = NEW.scope_type
    AND journal.scope_id = NEW.scope_id
    AND journal.posting_transaction = NEW.posting_transaction;
  IF debit_total <> NEW.amount THEN
    RAISE EXCEPTION 'a service settlement must match the order' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.assign_movement_cause()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  configured_kind text;
  configured_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a stock movement cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a stock movement cannot be changed' USING ERRCODE = '42501';
  END IF;
  configured_kind := NULLIF(pg_catalog.current_setting('bomi.movement_cause_kind', true), '');
  IF NULLIF(pg_catalog.current_setting('bomi.movement_cause_id', true), '') IS NOT NULL THEN
    configured_id := NULLIF(pg_catalog.current_setting('bomi.movement_cause_id', true), '')::uuid;
  END IF;
  IF configured_kind IS NULL THEN
    IF NEW.movement_kind = 'receipt' THEN
      NEW.cause_kind := 'receipt';
      NEW.cause_id := NEW.receipt_id;
    ELSE
      NEW.cause_kind := NEW.movement_kind;
      NEW.cause_id := NEW.id;
    END IF;
  ELSIF configured_kind = 'fb_production_consumption' AND NEW.movement_kind = 'issue' THEN
    NEW.cause_kind := configured_kind;
    NEW.cause_id := configured_id;
  ELSIF configured_kind = 'fb_production_yield' AND NEW.movement_kind = 'adjustment' THEN
    NEW.cause_kind := configured_kind;
    NEW.cause_id := configured_id;
  ELSIF configured_kind = 'fb_waste' AND NEW.movement_kind = 'issue' THEN
    NEW.cause_kind := configured_kind;
    NEW.cause_id := configured_id;
  ELSE
    RAISE EXCEPTION 'a stock movement cause is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NEW.cause_id IS NULL OR NEW.cause_kind IS NULL THEN
    RAISE EXCEPTION 'a stock movement cause is missing' USING ERRCODE = '23514';
  END IF;
  NEW.cause_transaction := pg_catalog.txid_current();
  RETURN NEW;
END
$$;

COMMENT ON FUNCTION bomi.assign_movement_cause() IS
  'Writes the movement cause from the transaction. A value supplied in the insert is ignored. The cause cannot be changed later.';

CREATE OR REPLACE FUNCTION bomi.enforce_movement_cause()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a stock movement cause is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  IF NEW.cause_kind = 'fb_production_consumption' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_production_consumptions AS consumption
      JOIN public.fb_production_batches AS batch
        ON batch.tenant_id = consumption.tenant_id AND batch.id = consumption.batch_id
      WHERE consumption.tenant_id = NEW.tenant_id
        AND consumption.movement_id = NEW.id
        AND consumption.batch_id = NEW.cause_id
        AND batch.posting_transaction = NEW.cause_transaction
        AND batch.scope_type = NEW.scope_type
        AND batch.scope_id = NEW.scope_id
        AND consumption.item_id = NEW.item_id
        AND consumption.quantity = NEW.quantity
    ) THEN
      RAISE EXCEPTION 'a consumption movement must belong to its production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'fb_production_yield' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_production_batches AS batch
      JOIN public.fb_products AS product
        ON product.tenant_id = batch.tenant_id AND product.id = batch.product_id
      WHERE batch.tenant_id = NEW.tenant_id
        AND batch.id = NEW.cause_id
        AND batch.output_movement_id = NEW.id
        AND batch.posting_transaction = NEW.cause_transaction
        AND batch.scope_type = NEW.scope_type
        AND batch.scope_id = NEW.scope_id
        AND product.inventory_item_id = NEW.item_id
        AND batch.yield_quantity = NEW.quantity
        AND batch.location_id = NEW.destination_location_id
    ) THEN
      RAISE EXCEPTION 'a yield movement must belong to its production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'fb_waste' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.fb_waste_records AS waste
      WHERE waste.tenant_id = NEW.tenant_id
        AND waste.id = NEW.cause_id
        AND waste.movement_id = NEW.id
        AND waste.posting_transaction = NEW.cause_transaction
        AND waste.scope_type = NEW.scope_type
        AND waste.scope_id = NEW.scope_id
        AND waste.item_id = NEW.item_id
        AND waste.quantity = NEW.quantity
        AND waste.location_id = NEW.source_location_id
    ) THEN
      RAISE EXCEPTION 'a waste movement must belong to its waste record' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind = 'receipt' THEN
    IF NEW.cause_id IS DISTINCT FROM NEW.receipt_id OR NEW.movement_kind IS DISTINCT FROM 'receipt' THEN
      RAISE EXCEPTION 'a receipt movement must belong to its goods receipt' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.cause_kind IN ('transfer', 'issue', 'adjustment') THEN
    IF NEW.cause_id IS DISTINCT FROM NEW.id OR NEW.cause_kind IS DISTINCT FROM NEW.movement_kind THEN
      RAISE EXCEPTION 'a stock movement must name itself as its cause' USING ERRCODE = '23514';
    END IF;
  ELSE
    RAISE EXCEPTION 'a stock movement cause is not recognised' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

COMMENT ON FUNCTION bomi.enforce_movement_cause() IS
  'Requires a food movement to match the batch or waste record created in the same transaction. A previously recorded movement cannot be attached later.';

CREATE OR REPLACE FUNCTION bomi.enforce_fb_movement_claim()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  found_kind text;
  found_cause uuid;
  found_transaction bigint;
  found_item uuid;
  found_quantity numeric(20, 4);
  found_scope_type text;
  found_scope_id uuid;
  found_source uuid;
  found_destination uuid;
  batch_transaction bigint;
  batch_location uuid;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a food movement claim is checked by its trigger' USING ERRCODE = '42501';
  END IF;
  IF TG_OP <> 'INSERT' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'fb_production_consumptions' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.source_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_source
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.movement_id;
    SELECT batch.posting_transaction, batch.location_id
    INTO batch_transaction, batch_location
    FROM public.fb_production_batches AS batch
    WHERE batch.tenant_id = NEW.tenant_id AND batch.id = NEW.batch_id;
    IF found_kind IS DISTINCT FROM 'fb_production_consumption'
       OR found_cause IS DISTINCT FROM NEW.batch_id
       OR found_transaction IS DISTINCT FROM batch_transaction
       OR found_item IS DISTINCT FROM NEW.item_id
       OR found_quantity IS DISTINCT FROM NEW.quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_source IS DISTINCT FROM batch_location
    THEN
      RAISE EXCEPTION 'a consumption movement must belong to this production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'fb_production_batches' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.destination_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_destination
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.output_movement_id;
    SELECT product.inventory_item_id INTO found_item
    FROM public.fb_products AS product
    WHERE product.tenant_id = NEW.tenant_id
      AND product.id = NEW.product_id
      AND product.inventory_item_id = found_item;
    IF found_kind IS DISTINCT FROM 'fb_production_yield'
       OR found_cause IS DISTINCT FROM NEW.id
       OR found_transaction IS DISTINCT FROM NEW.posting_transaction
       OR found_quantity IS DISTINCT FROM NEW.yield_quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_destination IS DISTINCT FROM NEW.location_id
       OR found_item IS NULL
    THEN
      RAISE EXCEPTION 'a yield movement must belong to this production batch' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'fb_waste_records' THEN
    SELECT movement.cause_kind, movement.cause_id, movement.cause_transaction, movement.item_id,
           movement.quantity, movement.scope_type, movement.scope_id, movement.source_location_id
    INTO found_kind, found_cause, found_transaction, found_item, found_quantity,
         found_scope_type, found_scope_id, found_source
    FROM public.inventory_movements AS movement
    WHERE movement.tenant_id = NEW.tenant_id AND movement.id = NEW.movement_id;
    IF found_kind IS DISTINCT FROM 'fb_waste'
       OR found_cause IS DISTINCT FROM NEW.id
       OR found_transaction IS DISTINCT FROM NEW.posting_transaction
       OR found_item IS DISTINCT FROM NEW.item_id
       OR found_quantity IS DISTINCT FROM NEW.quantity
       OR found_scope_type IS DISTINCT FROM NEW.scope_type
       OR found_scope_id IS DISTINCT FROM NEW.scope_id
       OR found_source IS DISTINCT FROM NEW.location_id
    THEN
      RAISE EXCEPTION 'a waste movement must belong to this waste record' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

COMMENT ON FUNCTION bomi.enforce_fb_movement_claim() IS
  'Rejects a batch, consumption, or waste row whose movement was created for a different event, tenant, node, or transaction.';

CREATE OR REPLACE FUNCTION bomi.enforce_requisition_quantity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  authorised_quantity numeric(20, 4);
  requisition_item uuid;
  ordered_quantity numeric(20, 4);
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'an order quantity is checked by its trigger' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a supply record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a supply record cannot be changed' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(hashtextextended(NEW.requisition_id::text, 0));
  SELECT requisition.quantity, requisition.item_id
  INTO authorised_quantity, requisition_item
  FROM public.procurement_requisitions AS requisition
  WHERE requisition.tenant_id = NEW.tenant_id
    AND requisition.id = NEW.requisition_id
  FOR UPDATE;
  IF authorised_quantity IS NULL THEN
    RAISE EXCEPTION 'an order requires a requisition' USING ERRCODE = '23514';
  END IF;
  IF NEW.item_id IS DISTINCT FROM requisition_item THEN
    RAISE EXCEPTION 'an order must use the requisition item' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(sum(purchase_order.quantity), 0)
  INTO ordered_quantity
  FROM public.procurement_orders AS purchase_order
  WHERE purchase_order.tenant_id = NEW.tenant_id
    AND purchase_order.requisition_id = NEW.requisition_id;
  IF ordered_quantity + NEW.quantity > authorised_quantity THEN
    RAISE EXCEPTION 'an order exceeds the requisition quantity' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

COMMENT ON FUNCTION bomi.enforce_requisition_quantity() IS
  'Caps the sum of order quantities at the requisition quantity for the same stock item. The requisition row is locked so two orders cannot pass the cap together. There is no separate unit column and no conversion.';

REVOKE ALL ON FUNCTION bomi.current_actor_holds_fb_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.fb_product_scope(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.fb_menu_scope(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.fb_order_scope(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_fb_production(uuid, uuid, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_fb_waste(text, uuid, uuid, uuid, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.settle_fb_service(uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_fb_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_fb_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_fb_production_stock() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_fb_waste_stock() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_fb_settlement_journal() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.assign_movement_cause() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_movement_cause() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_fb_movement_claim() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_requisition_quantity() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_fb_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.fb_product_scope(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.fb_menu_scope(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.fb_order_scope(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_fb_production(uuid, uuid, numeric) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_fb_waste(text, uuid, uuid, uuid, numeric, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.settle_fb_service(uuid, text, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_fb_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_fb_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_fb_production_stock() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_fb_waste_stock() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_fb_settlement_journal() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.assign_movement_cause() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_movement_cause() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_fb_movement_claim() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_requisition_quantity() TO bomi_app;

CREATE TRIGGER fb_products_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_products
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_products_owner BEFORE INSERT ON fb_products
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_products_scope BEFORE INSERT ON fb_products
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_products_audit AFTER INSERT OR UPDATE ON fb_products
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_recipe_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_recipe_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_recipe_lines_owner BEFORE INSERT ON fb_recipe_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_recipe_lines_scope BEFORE INSERT ON fb_recipe_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_recipe_lines_audit AFTER INSERT OR UPDATE ON fb_recipe_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_menus_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_menus
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_menus_owner BEFORE INSERT ON fb_menus
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_menus_scope BEFORE INSERT ON fb_menus
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_menus_audit AFTER INSERT OR UPDATE ON fb_menus
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_menu_products_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_menu_products
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_menu_products_owner BEFORE INSERT ON fb_menu_products
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_menu_products_scope BEFORE INSERT ON fb_menu_products
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_menu_products_audit AFTER INSERT OR UPDATE ON fb_menu_products
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_production_batches_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_production_batches
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_production_batches_owner BEFORE INSERT ON fb_production_batches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_production_batches_scope BEFORE INSERT ON fb_production_batches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_production_batches_audit AFTER INSERT OR UPDATE ON fb_production_batches
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER fb_production_batches_must_stock
  AFTER INSERT ON fb_production_batches
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_fb_production_stock();

CREATE TRIGGER fb_production_consumptions_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_production_consumptions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_production_consumptions_owner BEFORE INSERT ON fb_production_consumptions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_production_consumptions_scope BEFORE INSERT ON fb_production_consumptions
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_production_consumptions_audit AFTER INSERT OR UPDATE ON fb_production_consumptions
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_service_orders_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_service_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_service_orders_owner BEFORE INSERT ON fb_service_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_service_orders_scope BEFORE INSERT ON fb_service_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_service_orders_audit AFTER INSERT OR UPDATE ON fb_service_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_service_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_service_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_service_lines_owner BEFORE INSERT ON fb_service_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_service_lines_scope BEFORE INSERT ON fb_service_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_service_lines_audit AFTER INSERT OR UPDATE ON fb_service_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_service_settlements_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_service_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_service_settlements_owner BEFORE INSERT ON fb_service_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_service_settlements_scope BEFORE INSERT ON fb_service_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_service_settlements_audit AFTER INSERT OR UPDATE ON fb_service_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER fb_service_settlements_must_match
  AFTER INSERT ON fb_service_settlements
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_fb_settlement_journal();

CREATE TRIGGER fb_dispatches_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_dispatches
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_dispatches_owner BEFORE INSERT ON fb_dispatches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_dispatches_scope BEFORE INSERT ON fb_dispatches
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_dispatches_audit AFTER INSERT OR UPDATE ON fb_dispatches
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_returns_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_returns
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_returns_owner BEFORE INSERT ON fb_returns
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_returns_scope BEFORE INSERT ON fb_returns
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_returns_audit AFTER INSERT OR UPDATE ON fb_returns
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER fb_waste_records_enforce BEFORE INSERT OR UPDATE OR DELETE ON fb_waste_records
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_write();
CREATE TRIGGER fb_waste_records_owner BEFORE INSERT ON fb_waste_records
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_waste_records_scope BEFORE INSERT ON fb_waste_records
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_waste_records_audit AFTER INSERT OR UPDATE ON fb_waste_records
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER fb_waste_records_must_stock
  AFTER INSERT ON fb_waste_records
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_fb_waste_stock();

CREATE TRIGGER fb_permission_grants_administer BEFORE INSERT OR UPDATE ON fb_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER fb_permission_grants_owner BEFORE INSERT OR UPDATE ON fb_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER fb_permission_grants_scope BEFORE INSERT OR UPDATE ON fb_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER fb_permission_grants_permission BEFORE INSERT OR UPDATE ON fb_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_fb_permission();
CREATE TRIGGER fb_permission_grants_audit AFTER INSERT OR UPDATE ON fb_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER inventory_movements_cause
  BEFORE INSERT OR UPDATE OR DELETE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION bomi.assign_movement_cause();

CREATE CONSTRAINT TRIGGER inventory_movements_cause_must_match
  AFTER INSERT ON inventory_movements
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_movement_cause();

CREATE TRIGGER fb_production_batches_claim
  BEFORE INSERT ON fb_production_batches
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_movement_claim();

CREATE TRIGGER fb_production_consumptions_claim
  BEFORE INSERT ON fb_production_consumptions
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_movement_claim();

CREATE TRIGGER fb_waste_records_claim
  BEFORE INSERT ON fb_waste_records
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_fb_movement_claim();

CREATE TRIGGER procurement_orders_bound
  BEFORE INSERT OR UPDATE OR DELETE ON procurement_orders
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_requisition_quantity();
