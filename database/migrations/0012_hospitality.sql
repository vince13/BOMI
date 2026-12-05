-- BOMI-IMPL-012 hospitality accommodation.
-- Rooms, reservations, front desk, housekeeping, guests, and maintenance stay in this module.
-- A kitchen, a recipe, and a food order stay in Food & Beverage. Construction is not built.
-- A stay settlement posts the shared ledger. It does not create a second ledger and it does not move stock.
-- A quoted amount is stored on the reservation and cannot be rewritten. This file does not add a rate plan or a channel.
-- No screen. authority_limits.enforcement stays not_enforced.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111162', 'hospitality.read', 'Read hospitality', 'hospitality', 'Read rooms, reservations, stays, guests, housekeeping, and maintenance at one node. It does not grant finance, stock, food, or workflow authority.'),
  ('11111111-1111-4111-8111-111111111163', 'hospitality.manage_rooms', 'Manage rooms', 'hospitality', 'Record a room category and a physical room. It does not reserve the room.'),
  ('11111111-1111-4111-8111-111111111164', 'hospitality.record_reservation', 'Record a reservation', 'hospitality', 'Record a reservation or its cancellation. Cancellation does not post a refund.'),
  ('11111111-1111-4111-8111-111111111165', 'hospitality.record_stay', 'Record a stay', 'hospitality', 'Record check-in, check-out, and a link to a food order. It does not create the food order.'),
  ('11111111-1111-4111-8111-111111111166', 'hospitality.record_housekeeping', 'Record housekeeping', 'hospitality', 'Record a housekeeping observation. It does not change the reservation.'),
  ('11111111-1111-4111-8111-111111111167', 'hospitality.record_maintenance', 'Record maintenance', 'hospitality', 'Record a guest-room block or a maintenance observation. An outage that blocks sale is recorded by the hospitality function.'),
  ('11111111-1111-4111-8111-111111111168', 'hospitality.record_guest', 'Record a guest', 'hospitality', 'Record a guest display name and a request or complaint. It does not store an identity document or a payment card.');

CREATE TABLE hospitality_room_categories (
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

COMMENT ON TABLE hospitality_room_categories IS
  'A room category. It is not a physical room and it does not set a price.';

CREATE TABLE hospitality_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  category_id uuid NOT NULL,
  room_number text NOT NULL CHECK (length(btrim(room_number)) > 0),
  occupancy integer NOT NULL CHECK (occupancy > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, room_number),
  FOREIGN KEY (tenant_id, category_id) REFERENCES hospitality_room_categories (tenant_id, id)
);

COMMENT ON TABLE hospitality_rooms IS
  'One physical room. Commercial, housekeeping, and maintenance state are later records. This table has no status column.';

CREATE TABLE hospitality_guests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  display_name text NOT NULL CHECK (length(btrim(display_name)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE hospitality_guests IS
  'A guest display name. Identity documents, contact details, and payment cards are not columns.';

CREATE TABLE hospitality_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  guest_id uuid NOT NULL,
  room_id uuid NOT NULL,
  arrives_on date NOT NULL,
  departs_on date NOT NULL CHECK (departs_on > arrives_on),
  guest_count integer NOT NULL CHECK (guest_count > 0),
  quoted_amount numeric(20, 4) NOT NULL CHECK (quoted_amount > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  source_label text NOT NULL CHECK (length(btrim(source_label)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, guest_id) REFERENCES hospitality_guests (tenant_id, id),
  FOREIGN KEY (tenant_id, room_id) REFERENCES hospitality_rooms (tenant_id, id)
);

COMMENT ON TABLE hospitality_reservations IS
  'One room for one date span. The quoted amount stays on this row. Departure is the first date the room is free. Overbooking is refused.';

CREATE TABLE hospitality_reservation_cancellations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  reservation_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, reservation_id),
  FOREIGN KEY (tenant_id, reservation_id) REFERENCES hospitality_reservations (tenant_id, id)
);

COMMENT ON TABLE hospitality_reservation_cancellations IS
  'A cancellation keeps the reservation. It does not post a refund and it does not delete the booking.';

CREATE TABLE hospitality_room_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  room_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on > starts_on),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, room_id) REFERENCES hospitality_rooms (tenant_id, id)
);

COMMENT ON TABLE hospitality_room_blocks IS
  'A room held out of sale. A later release row ends the block. The block itself is not deleted.';

CREATE TABLE hospitality_block_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  block_id uuid NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, block_id),
  FOREIGN KEY (tenant_id, block_id) REFERENCES hospitality_room_blocks (tenant_id, id)
);

CREATE TABLE hospitality_stays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  reservation_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, reservation_id),
  FOREIGN KEY (tenant_id, reservation_id) REFERENCES hospitality_reservations (tenant_id, id)
);

COMMENT ON TABLE hospitality_stays IS
  'Check-in. It does not change the reservation and it does not post a journal.';

CREATE TABLE hospitality_departures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  stay_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, stay_id),
  FOREIGN KEY (tenant_id, stay_id) REFERENCES hospitality_stays (tenant_id, id)
);

COMMENT ON TABLE hospitality_departures IS
  'Check-out. It does not delete the stay and it does not post a journal.';

CREATE TABLE hospitality_stay_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  departure_id uuid NOT NULL,
  journal_id uuid NOT NULL,
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, departure_id),
  UNIQUE (tenant_id, journal_id),
  FOREIGN KEY (tenant_id, departure_id) REFERENCES hospitality_departures (tenant_id, id),
  FOREIGN KEY (tenant_id, journal_id) REFERENCES finance_journals (tenant_id, id)
);

COMMENT ON TABLE hospitality_stay_settlements IS
  'One shared journal for one departure. The amount is the reservation quote. It does not refund outside the ledger and it does not move stock.';

CREATE TABLE hospitality_housekeeping (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  room_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('dirty', 'in_progress', 'inspected')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, room_id) REFERENCES hospitality_rooms (tenant_id, id)
);

COMMENT ON TABLE hospitality_housekeeping IS
  'One housekeeping observation. A later observation is another row. It does not sell or block the room.';

CREATE TABLE hospitality_maintenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  room_id uuid NOT NULL,
  asset_id uuid,
  kind text NOT NULL CHECK (kind IN ('requested', 'under_maintenance', 'out_of_service', 'returned_to_service')),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  starts_on date,
  ends_on date,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, room_id) REFERENCES hospitality_rooms (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES assets (tenant_id, id),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on > starts_on)
);

COMMENT ON TABLE hospitality_maintenance IS
  'Accommodation maintenance. It may cite a shared asset. It does not create an asset, post a journal, or move stock. An outage that blocks sale also inserts a room block.';

CREATE TABLE hospitality_guest_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  guest_id uuid NOT NULL,
  reservation_id uuid,
  kind text NOT NULL CHECK (kind IN ('request', 'complaint')),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, guest_id) REFERENCES hospitality_guests (tenant_id, id),
  FOREIGN KEY (tenant_id, reservation_id) REFERENCES hospitality_reservations (tenant_id, id)
);

COMMENT ON TABLE hospitality_guest_requests IS
  'A request or a complaint. It does not decide a workflow task and it does not post a journal.';

CREATE TABLE hospitality_service_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  reservation_id uuid NOT NULL,
  service_order_id uuid NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, reservation_id, service_order_id),
  FOREIGN KEY (tenant_id, reservation_id) REFERENCES hospitality_reservations (tenant_id, id),
  FOREIGN KEY (tenant_id, service_order_id) REFERENCES fb_service_orders (tenant_id, id)
);

COMMENT ON TABLE hospitality_service_links IS
  'A stay citing a food order. The insert requires a hospitality-to-food write grant. It does not create or change the food order.';

CREATE TABLE hospitality_permission_grants (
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

CREATE UNIQUE INDEX hospitality_permission_grants_one_active
  ON hospitality_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX hospitality_room_categories_tenant_idx ON hospitality_room_categories (tenant_id, scope_id);
CREATE INDEX hospitality_rooms_tenant_idx ON hospitality_rooms (tenant_id, scope_id);
CREATE INDEX hospitality_guests_tenant_idx ON hospitality_guests (tenant_id, scope_id);
CREATE INDEX hospitality_reservations_tenant_idx ON hospitality_reservations (tenant_id, room_id);
CREATE INDEX hospitality_reservation_cancellations_tenant_idx ON hospitality_reservation_cancellations (tenant_id, scope_id);
CREATE INDEX hospitality_room_blocks_tenant_idx ON hospitality_room_blocks (tenant_id, room_id);
CREATE INDEX hospitality_block_releases_tenant_idx ON hospitality_block_releases (tenant_id, scope_id);
CREATE INDEX hospitality_stays_tenant_idx ON hospitality_stays (tenant_id, scope_id);
CREATE INDEX hospitality_departures_tenant_idx ON hospitality_departures (tenant_id, scope_id);
CREATE INDEX hospitality_stay_settlements_tenant_idx ON hospitality_stay_settlements (tenant_id, scope_id);
CREATE INDEX hospitality_housekeeping_tenant_idx ON hospitality_housekeeping (tenant_id, room_id);
CREATE INDEX hospitality_maintenance_tenant_idx ON hospitality_maintenance (tenant_id, room_id);
CREATE INDEX hospitality_guest_requests_tenant_idx ON hospitality_guest_requests (tenant_id, scope_id);
CREATE INDEX hospitality_service_links_tenant_idx ON hospitality_service_links (tenant_id, scope_id);
CREATE INDEX hospitality_permission_grants_tenant_idx ON hospitality_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_hospitality_permission(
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
    FROM public.hospitality_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_hospitality_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_hospitality_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_hospitality_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_hospitality_permission(text, text, uuid) IS
  'True only for the session actor, the named hospitality permission, and the same node. A hospitality permission does not grant finance, stock, food, or workflow authority.';

CREATE OR REPLACE FUNCTION bomi.hospitality_reference(kind text, reference_id uuid)
RETURNS TABLE (
  scope_type text,
  scope_id uuid,
  occupancy integer,
  room_id uuid,
  arrives_on date,
  departs_on date,
  quoted_amount numeric,
  currency_code text,
  has_stay boolean,
  has_cancellation boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a hospitality reference is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF kind = 'category' THEN
    RETURN QUERY
    SELECT category.scope_type, category.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_room_categories AS category
    WHERE category.tenant_id = bomi.current_tenant_id() AND category.id = reference_id;
  ELSIF kind = 'room' THEN
    RETURN QUERY
    SELECT room.scope_type, room.scope_id, room.occupancy, room.id, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_rooms AS room
    WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = reference_id;
  ELSIF kind = 'guest' THEN
    RETURN QUERY
    SELECT guest.scope_type, guest.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_guests AS guest
    WHERE guest.tenant_id = bomi.current_tenant_id() AND guest.id = reference_id;
  ELSIF kind = 'reservation' THEN
    RETURN QUERY
    SELECT reservation.scope_type, reservation.scope_id, NULL::integer, reservation.room_id, reservation.arrives_on, reservation.departs_on, reservation.quoted_amount, reservation.currency_code,
      EXISTS (
        SELECT 1 FROM public.hospitality_stays AS stay
        WHERE stay.tenant_id = reservation.tenant_id AND stay.reservation_id = reservation.id
      ),
      EXISTS (
        SELECT 1 FROM public.hospitality_reservation_cancellations AS cancellation
        WHERE cancellation.tenant_id = reservation.tenant_id AND cancellation.reservation_id = reservation.id
      )
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id() AND reservation.id = reference_id;
  ELSIF kind = 'block' THEN
    RETURN QUERY
    SELECT block.scope_type, block.scope_id, NULL::integer, block.room_id, block.starts_on, block.ends_on, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_room_blocks AS block
    WHERE block.tenant_id = bomi.current_tenant_id() AND block.id = reference_id;
  ELSIF kind = 'stay' THEN
    RETURN QUERY
    SELECT stay.scope_type, stay.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.hospitality_stays AS stay
    WHERE stay.tenant_id = bomi.current_tenant_id() AND stay.id = reference_id;
  ELSIF kind = 'asset' THEN
    RETURN QUERY
    SELECT asset.scope_type, asset.scope_id, NULL::integer, NULL::uuid, NULL::date, NULL::date, NULL::numeric, NULL::text, false, false
    FROM public.assets AS asset
    WHERE asset.tenant_id = bomi.current_tenant_id() AND asset.id = reference_id;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.refuse_room_double_booking(
  target_room uuid,
  span_start date,
  span_end date
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a room booking is checked by its record' USING ERRCODE = '42501';
  END IF;
  IF span_end IS NULL OR span_start IS NULL OR span_end <= span_start THEN
    RAISE EXCEPTION 'a stay needs an arrival before departure' USING ERRCODE = '23514';
  END IF;
  PERFORM 1
  FROM public.hospitality_rooms AS room
  WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = target_room
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'the room is not at this node' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.hospitality_reservations AS reservation
    WHERE reservation.tenant_id = bomi.current_tenant_id()
      AND reservation.room_id = target_room
      AND reservation.arrives_on < span_end
      AND span_start < reservation.departs_on
      AND NOT EXISTS (
        SELECT 1 FROM public.hospitality_reservation_cancellations AS cancellation
        WHERE cancellation.tenant_id = reservation.tenant_id
          AND cancellation.reservation_id = reservation.id
      )
  ) THEN
    RAISE EXCEPTION 'a room is already reserved' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.hospitality_room_blocks AS block
    WHERE block.tenant_id = bomi.current_tenant_id()
      AND block.room_id = target_room
      AND block.starts_on < span_end
      AND span_start < block.ends_on
      AND NOT EXISTS (
        SELECT 1 FROM public.hospitality_block_releases AS release
        WHERE release.tenant_id = block.tenant_id AND release.block_id = block.id
      )
  ) THEN
    RAISE EXCEPTION 'a room is blocked' USING ERRCODE = '23514';
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION bomi.reject_invalid_hospitality_permission()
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
    'hospitality.read',
    'hospitality.manage_rooms',
    'hospitality.record_reservation',
    'hospitality.record_stay',
    'hospitality.record_housekeeping',
    'hospitality.record_maintenance',
    'hospitality.record_guest'
  ) THEN
    RAISE EXCEPTION 'permission is outside hospitality access' USING ERRCODE = '23514';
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
      RAISE EXCEPTION 'a hospitality permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_hospitality_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  required_permission text;
  reference_scope_type text;
  reference_scope_id uuid;
  reference_occupancy integer;
  reference_room uuid;
  reference_has_stay boolean;
  order_scope_type text;
  order_scope_id uuid;
  trusted_record boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a hospitality record cannot be removed' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a hospitality record cannot be changed' USING ERRCODE = '42501';
  END IF;

  -- bomi.hospitality_record is a USERSET custom GUC, so any session, including
  -- the request role, can set it (PostgreSQL parameter privileges cannot restrict
  -- a USERSET parameter). It is therefore honoured only when the effective role
  -- is not bomi_app. Inside the SECURITY DEFINER helpers current_user is the
  -- function owner, so their writes keep the trusted bypass. A direct bomi_app
  -- write always takes the full check sequence below, flag or no flag. COALESCE
  -- keeps the test boolean: an unset flag is not a trusted flag.
  trusted_record := current_user <> 'bomi_app'
    AND COALESCE(pg_catalog.current_setting('bomi.hospitality_record', true), '') = 'open';

  IF TG_TABLE_NAME = 'hospitality_room_blocks' THEN
    PERFORM bomi.refuse_room_double_booking(NEW.room_id, NEW.starts_on, NEW.ends_on);
    IF trusted_record THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_maintenance' THEN
    IF NEW.kind NOT IN ('requested', 'under_maintenance', 'out_of_service', 'returned_to_service') THEN
      RAISE EXCEPTION 'a maintenance kind is not recognised' USING ERRCODE = '23514';
    END IF;
    IF NEW.kind <> 'requested' AND NOT trusted_record THEN
      RAISE EXCEPTION 'a room outage is recorded through the hospitality function' USING ERRCODE = '42501';
    END IF;
    IF trusted_record THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_block_releases' AND trusted_record THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_stay_settlements' THEN
    IF NOT trusted_record THEN
      RAISE EXCEPTION 'a stay is settled through the hospitality function' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF current_user <> 'bomi_app' THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.module_is_active('hospitality', NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'hospitality is not active at this node' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME IN ('hospitality_room_categories', 'hospitality_rooms') THEN
    required_permission := 'hospitality.manage_rooms';
  ELSIF TG_TABLE_NAME IN ('hospitality_guests', 'hospitality_guest_requests') THEN
    required_permission := 'hospitality.record_guest';
  ELSIF TG_TABLE_NAME IN ('hospitality_reservations', 'hospitality_reservation_cancellations') THEN
    required_permission := 'hospitality.record_reservation';
  ELSIF TG_TABLE_NAME IN ('hospitality_stays', 'hospitality_departures', 'hospitality_service_links') THEN
    required_permission := 'hospitality.record_stay';
  ELSIF TG_TABLE_NAME = 'hospitality_housekeeping' THEN
    required_permission := 'hospitality.record_housekeeping';
  ELSIF TG_TABLE_NAME IN ('hospitality_room_blocks', 'hospitality_block_releases', 'hospitality_maintenance') THEN
    required_permission := 'hospitality.record_maintenance';
  ELSE
    RAISE EXCEPTION 'hospitality record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_hospitality_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'hospitality_rooms' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('category', NEW.category_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the room category is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_reservations' THEN
    SELECT reference.scope_type, reference.scope_id, reference.occupancy
    INTO reference_scope_type, reference_scope_id, reference_occupancy
    FROM bomi.hospitality_reference('room', NEW.room_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the room is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.guest_count > reference_occupancy THEN
      RAISE EXCEPTION 'a room cannot hold that many guests' USING ERRCODE = '23514';
    END IF;
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('guest', NEW.guest_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the guest is not at this node' USING ERRCODE = '23514';
    END IF;
    PERFORM bomi.refuse_room_double_booking(NEW.room_id, NEW.arrives_on, NEW.departs_on);
  END IF;

  IF TG_TABLE_NAME = 'hospitality_reservation_cancellations' THEN
    SELECT reference.scope_type, reference.scope_id, reference.has_stay
    INTO reference_scope_type, reference_scope_id, reference_has_stay
    FROM bomi.hospitality_reference('reservation', NEW.reservation_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the reservation is not at this node' USING ERRCODE = '23514';
    END IF;
    IF reference_has_stay THEN
      RAISE EXCEPTION 'a checked-in reservation is closed by departure' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_room_blocks' OR TG_TABLE_NAME = 'hospitality_housekeeping' OR TG_TABLE_NAME = 'hospitality_maintenance' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('room', NEW.room_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the room is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  -- The table test is a separate statement. PostgreSQL resolves NEW.asset_id while
  -- initialising one combined condition, so an AND guard does not protect it on a
  -- table that has no asset_id column.
  IF TG_TABLE_NAME = 'hospitality_maintenance' THEN
    IF NEW.asset_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.hospitality_reference('asset', NEW.asset_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the asset is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_block_releases' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('block', NEW.block_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the room block is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_stays' THEN
    SELECT reference.scope_type, reference.scope_id, reference.has_cancellation
    INTO reference_scope_type, reference_scope_id, reference_has_stay
    FROM bomi.hospitality_reference('reservation', NEW.reservation_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the reservation is not at this node' USING ERRCODE = '23514';
    END IF;
    IF reference_has_stay THEN
      RAISE EXCEPTION 'a cancelled reservation is not checked in' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_departures' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('stay', NEW.stay_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the stay is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_guest_requests' THEN
    SELECT reference.scope_type, reference.scope_id
    INTO reference_scope_type, reference_scope_id
    FROM bomi.hospitality_reference('guest', NEW.guest_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the guest is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NEW.reservation_id IS NOT NULL THEN
      SELECT reference.scope_type, reference.scope_id
      INTO reference_scope_type, reference_scope_id
      FROM bomi.hospitality_reference('reservation', NEW.reservation_id) AS reference;
      IF reference_scope_type IS NULL
         OR reference_scope_type IS DISTINCT FROM NEW.scope_type
         OR reference_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the reservation is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_service_links' THEN
    SELECT reference.scope_type, reference.scope_id, reference.room_id
    INTO reference_scope_type, reference_scope_id, reference_room
    FROM bomi.hospitality_reference('reservation', NEW.reservation_id) AS reference;
    IF reference_scope_type IS NULL
       OR reference_scope_type IS DISTINCT FROM NEW.scope_type
       OR reference_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the reservation is not at this node' USING ERRCODE = '23514';
    END IF;
    IF NOT bomi.current_actor_may_cross_module(
      'hospitality', 'food_and_beverage', 'write', NEW.scope_type, NEW.scope_id
    ) THEN
      RAISE EXCEPTION 'module access is not granted' USING ERRCODE = '42501';
    END IF;
    SELECT service_order.scope_type, service_order.scope_id
    INTO order_scope_type, order_scope_id
    FROM bomi.fb_order_scope(NEW.service_order_id) AS service_order;
    IF order_scope_type IS NULL
       OR order_scope_type IS DISTINCT FROM NEW.scope_type
       OR order_scope_id IS DISTINCT FROM NEW.scope_id
    THEN
      RAISE EXCEPTION 'the service order is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_hospitality_settlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  debit_total numeric(20, 4);
  quoted numeric(20, 4);
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a stay settlement is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT reservation.quoted_amount INTO quoted
  FROM public.hospitality_departures AS departure
  JOIN public.hospitality_stays AS stay
    ON stay.tenant_id = departure.tenant_id AND stay.id = departure.stay_id
  JOIN public.hospitality_reservations AS reservation
    ON reservation.tenant_id = stay.tenant_id AND reservation.id = stay.reservation_id
  WHERE departure.tenant_id = NEW.tenant_id
    AND departure.id = NEW.departure_id
    AND departure.scope_type = NEW.scope_type
    AND departure.scope_id = NEW.scope_id;
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  JOIN public.finance_journals AS journal
    ON journal.tenant_id = line.tenant_id AND journal.id = line.journal_id
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.journal_id
    AND journal.scope_type = NEW.scope_type
    AND journal.scope_id = NEW.scope_id
    AND journal.posting_transaction = NEW.posting_transaction;
  IF quoted IS NULL OR debit_total <> NEW.amount OR NEW.amount <> quoted THEN
    RAISE EXCEPTION 'a stay settlement must match the reservation' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_hospitality_outage(
  target_scope_type text,
  target_scope_id uuid,
  target_room uuid,
  target_asset uuid,
  outage_kind text,
  span_start date,
  span_end date,
  outage_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  block_id uuid := gen_random_uuid();
  room_scope_type text;
  room_scope_id uuid;
  asset_scope_type text;
  asset_scope_id uuid;
BEGIN
  SELECT room.scope_type, room.scope_id INTO room_scope_type, room_scope_id
  FROM public.hospitality_rooms AS room
  WHERE room.tenant_id = bomi.current_tenant_id() AND room.id = target_room;
  IF room_scope_type IS NULL
     OR room_scope_type IS DISTINCT FROM target_scope_type
     OR room_scope_id IS DISTINCT FROM target_scope_id
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('hospitality', target_scope_type, target_scope_id)
     OR NOT bomi.current_actor_holds_hospitality_permission('hospitality.record_maintenance', target_scope_type, target_scope_id)
  THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;
  IF outage_kind NOT IN ('under_maintenance', 'out_of_service') OR span_end <= span_start OR outage_reason IS NULL OR length(btrim(outage_reason)) = 0 THEN
    RAISE EXCEPTION 'a maintenance kind is not recognised' USING ERRCODE = '23514';
  END IF;
  IF target_asset IS NOT NULL THEN
    SELECT asset.scope_type, asset.scope_id INTO asset_scope_type, asset_scope_id
    FROM public.assets AS asset
    WHERE asset.tenant_id = bomi.current_tenant_id() AND asset.id = target_asset;
    IF asset_scope_type IS NULL
       OR asset_scope_type IS DISTINCT FROM target_scope_type
       OR asset_scope_id IS DISTINCT FROM target_scope_id
    THEN
      RAISE EXCEPTION 'the asset is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;
  PERFORM pg_catalog.set_config('bomi.hospitality_record', 'open', true);
  INSERT INTO public.hospitality_maintenance (
    tenant_id, room_id, asset_id, kind, description, starts_on, ends_on, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), target_room, target_asset, outage_kind, outage_reason, span_start, span_end,
    target_scope_type, target_scope_id, bomi.current_user_account_id()
  );
  INSERT INTO public.hospitality_room_blocks (
    id, tenant_id, room_id, reason, starts_on, ends_on, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    block_id, bomi.current_tenant_id(), target_room, outage_reason, span_start, span_end,
    target_scope_type, target_scope_id, bomi.current_user_account_id()
  );
  PERFORM pg_catalog.set_config('bomi.hospitality_record', '', true);
  RETURN block_id;
END
$$;

COMMENT ON FUNCTION bomi.record_hospitality_outage(text, uuid, uuid, uuid, text, date, date, text) IS
  'Records an outage and the room block that takes the room out of sale. It does not post a journal or move stock.';

CREATE OR REPLACE FUNCTION bomi.release_hospitality_outage(target_block uuid, release_reason text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  block_scope_type text;
  block_scope_id uuid;
  block_room uuid;
  block_start date;
  block_end date;
  release_id uuid;
BEGIN
  SELECT block.scope_type, block.scope_id, block.room_id, block.starts_on, block.ends_on
  INTO block_scope_type, block_scope_id, block_room, block_start, block_end
  FROM public.hospitality_room_blocks AS block
  WHERE block.tenant_id = bomi.current_tenant_id() AND block.id = target_block;
  IF block_scope_type IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('hospitality', block_scope_type, block_scope_id)
     OR NOT bomi.current_actor_holds_hospitality_permission('hospitality.record_maintenance', block_scope_type, block_scope_id)
     OR release_reason IS NULL
     OR length(btrim(release_reason)) = 0
  THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.set_config('bomi.hospitality_record', 'open', true);
  INSERT INTO public.hospitality_block_releases (
    tenant_id, block_id, reason, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), target_block, release_reason, block_scope_type, block_scope_id, bomi.current_user_account_id()
  ) RETURNING id INTO release_id;
  INSERT INTO public.hospitality_maintenance (
    tenant_id, room_id, kind, description, starts_on, ends_on, scope_type, scope_id, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), block_room, 'returned_to_service', release_reason, block_start, block_end,
    block_scope_type, block_scope_id, bomi.current_user_account_id()
  );
  PERFORM pg_catalog.set_config('bomi.hospitality_record', '', true);
  RETURN release_id;
END
$$;

COMMENT ON FUNCTION bomi.release_hospitality_outage(uuid, text) IS
  'Releases one room block and records the return to service. It does not delete the block.';

CREATE OR REPLACE FUNCTION bomi.settle_hospitality_stay(
  target_departure uuid,
  target_currency text,
  lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  stay_scope_type text;
  stay_scope_id uuid;
  quoted numeric(20, 4);
  quoted_currency text;
  posted_journal uuid;
  debit_total numeric(20, 4);
  settlement_id uuid;
BEGIN
  SELECT departure.scope_type, departure.scope_id, reservation.quoted_amount, reservation.currency_code
  INTO stay_scope_type, stay_scope_id, quoted, quoted_currency
  FROM public.hospitality_departures AS departure
  JOIN public.hospitality_stays AS stay
    ON stay.tenant_id = departure.tenant_id AND stay.id = departure.stay_id
  JOIN public.hospitality_reservations AS reservation
    ON reservation.tenant_id = stay.tenant_id AND reservation.id = stay.reservation_id
  WHERE departure.tenant_id = bomi.current_tenant_id() AND departure.id = target_departure;
  IF stay_scope_type IS NULL
     OR bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.module_is_active('hospitality', stay_scope_type, stay_scope_id)
     OR NOT bomi.current_actor_holds_hospitality_permission('hospitality.record_stay', stay_scope_type, stay_scope_id)
  THEN
    RAISE EXCEPTION 'hospitality access is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_currency IS DISTINCT FROM quoted_currency THEN
    RAISE EXCEPTION 'a stay settlement must match the reservation' USING ERRCODE = '23514';
  END IF;
  posted_journal := bomi.record_posted_journal(stay_scope_type, stay_scope_id, target_currency, lines);
  SELECT COALESCE(sum(line.debit_amount), 0) INTO debit_total
  FROM public.finance_journal_lines AS line
  WHERE line.tenant_id = bomi.current_tenant_id() AND line.journal_id = posted_journal;
  IF debit_total <> quoted THEN
    RAISE EXCEPTION 'a stay settlement must match the reservation' USING ERRCODE = '23514';
  END IF;
  PERFORM pg_catalog.set_config('bomi.hospitality_record', 'open', true);
  INSERT INTO public.hospitality_stay_settlements (
    tenant_id, departure_id, journal_id, amount, scope_type, scope_id, posting_transaction, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(), target_departure, posted_journal, quoted, stay_scope_type, stay_scope_id,
    pg_catalog.txid_current(), bomi.current_user_account_id()
  ) RETURNING id INTO settlement_id;
  PERFORM pg_catalog.set_config('bomi.hospitality_record', '', true);
  RETURN settlement_id;
END
$$;

COMMENT ON FUNCTION bomi.settle_hospitality_stay(uuid, text, jsonb) IS
  'Posts one shared journal for one departure when the debit total equals the quoted amount. It does not change the reservation and it does not move stock.';

REVOKE ALL ON FUNCTION bomi.current_actor_holds_hospitality_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.hospitality_reference(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.refuse_room_double_booking(uuid, date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_hospitality_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_hospitality_write() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_hospitality_settlement() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.record_hospitality_outage(text, uuid, uuid, uuid, text, date, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.release_hospitality_outage(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.settle_hospitality_stay(uuid, text, jsonb) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_hospitality_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.hospitality_reference(text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.refuse_room_double_booking(uuid, date, date) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_hospitality_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_hospitality_write() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_hospitality_settlement() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_hospitality_outage(text, uuid, uuid, uuid, text, date, date, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.release_hospitality_outage(uuid, text) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.settle_hospitality_stay(uuid, text, jsonb) TO bomi_app;

CREATE TRIGGER hospitality_room_categories_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_room_categories
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_room_categories_owner BEFORE INSERT ON hospitality_room_categories
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_room_categories_scope BEFORE INSERT ON hospitality_room_categories
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_room_categories_audit AFTER INSERT OR UPDATE ON hospitality_room_categories
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_rooms_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_rooms
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_rooms_owner BEFORE INSERT ON hospitality_rooms
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_rooms_scope BEFORE INSERT ON hospitality_rooms
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_rooms_audit AFTER INSERT OR UPDATE ON hospitality_rooms
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_guests_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_guests
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_guests_owner BEFORE INSERT ON hospitality_guests
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_guests_scope BEFORE INSERT ON hospitality_guests
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_guests_audit AFTER INSERT OR UPDATE ON hospitality_guests
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_reservations_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_reservations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_reservations_owner BEFORE INSERT ON hospitality_reservations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_reservations_scope BEFORE INSERT ON hospitality_reservations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_reservations_audit AFTER INSERT OR UPDATE ON hospitality_reservations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_reservation_cancellations_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_reservation_cancellations
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_reservation_cancellations_owner BEFORE INSERT ON hospitality_reservation_cancellations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_reservation_cancellations_scope BEFORE INSERT ON hospitality_reservation_cancellations
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_reservation_cancellations_audit AFTER INSERT OR UPDATE ON hospitality_reservation_cancellations
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_room_blocks_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_room_blocks
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_room_blocks_owner BEFORE INSERT ON hospitality_room_blocks
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_room_blocks_scope BEFORE INSERT ON hospitality_room_blocks
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_room_blocks_audit AFTER INSERT OR UPDATE ON hospitality_room_blocks
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_block_releases_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_block_releases
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_block_releases_owner BEFORE INSERT ON hospitality_block_releases
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_block_releases_scope BEFORE INSERT ON hospitality_block_releases
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_block_releases_audit AFTER INSERT OR UPDATE ON hospitality_block_releases
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_stays_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_stays
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_stays_owner BEFORE INSERT ON hospitality_stays
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_stays_scope BEFORE INSERT ON hospitality_stays
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_stays_audit AFTER INSERT OR UPDATE ON hospitality_stays
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_departures_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_departures
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_departures_owner BEFORE INSERT ON hospitality_departures
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_departures_scope BEFORE INSERT ON hospitality_departures
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_departures_audit AFTER INSERT OR UPDATE ON hospitality_departures
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_stay_settlements_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_stay_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_stay_settlements_owner BEFORE INSERT ON hospitality_stay_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_stay_settlements_scope BEFORE INSERT ON hospitality_stay_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_stay_settlements_audit AFTER INSERT OR UPDATE ON hospitality_stay_settlements
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER hospitality_stay_settlements_must_match
  AFTER INSERT ON hospitality_stay_settlements
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_hospitality_settlement();

CREATE TRIGGER hospitality_housekeeping_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_housekeeping
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_housekeeping_owner BEFORE INSERT ON hospitality_housekeeping
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_housekeeping_scope BEFORE INSERT ON hospitality_housekeeping
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_housekeeping_audit AFTER INSERT OR UPDATE ON hospitality_housekeeping
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_maintenance_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_maintenance
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_maintenance_owner BEFORE INSERT ON hospitality_maintenance
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_maintenance_scope BEFORE INSERT ON hospitality_maintenance
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_maintenance_audit AFTER INSERT OR UPDATE ON hospitality_maintenance
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_guest_requests_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_guest_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_guest_requests_owner BEFORE INSERT ON hospitality_guest_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_guest_requests_scope BEFORE INSERT ON hospitality_guest_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_guest_requests_audit AFTER INSERT OR UPDATE ON hospitality_guest_requests
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_service_links_enforce BEFORE INSERT OR UPDATE OR DELETE ON hospitality_service_links
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_hospitality_write();
CREATE TRIGGER hospitality_service_links_owner BEFORE INSERT ON hospitality_service_links
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_service_links_scope BEFORE INSERT ON hospitality_service_links
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_service_links_audit AFTER INSERT OR UPDATE ON hospitality_service_links
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER hospitality_permission_grants_administer BEFORE INSERT OR UPDATE ON hospitality_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER hospitality_permission_grants_owner BEFORE INSERT OR UPDATE ON hospitality_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER hospitality_permission_grants_scope BEFORE INSERT OR UPDATE ON hospitality_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER hospitality_permission_grants_permission BEFORE INSERT OR UPDATE ON hospitality_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_hospitality_permission();
CREATE TRIGGER hospitality_permission_grants_audit AFTER INSERT OR UPDATE ON hospitality_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
