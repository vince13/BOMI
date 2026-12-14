-- Workstream G Phase 1 commerce RLS. Apply after 0030 and functions/004.
-- No PUBLIC grants and no DELETE. Public storefront policies only apply when the server has
-- verified a storefront credential and set bomi.storefront_id transaction-locally.
-- Operator policies require an active membership, the selected tenant and an exact commerce grant.

REVOKE ALL ON TABLE
  commerce_permission_grants,
  commerce_storefronts,
  commerce_storefront_domains,
  commerce_storefront_capabilities,
  commerce_storefront_credentials,
  commerce_storefront_request_nonces,
  commerce_rate_limit_counters,
  geo_countries,
  geo_states,
  geo_lgas,
  geo_localities,
  commerce_geography_aliases,
  commerce_categories,
  commerce_products,
  commerce_product_variants,
  commerce_media,
  commerce_product_media,
  commerce_price_lists,
  commerce_prices,
  commerce_availability,
  commerce_storefront_catalogue,
  commerce_delivery_zones,
  commerce_delivery_zone_areas,
  commerce_delivery_slots,
  commerce_collection_points,
  commerce_customers,
  commerce_customer_storefronts,
  commerce_policy_versions,
  commerce_consents,
  commerce_quotes,
  commerce_quote_lines,
  commerce_orders,
  commerce_order_lines,
  commerce_order_events
FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON commerce_permission_grants TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_storefronts TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_storefront_domains TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_storefront_capabilities TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_storefront_credentials TO bomi_app;
GRANT SELECT ON geo_countries, geo_states, geo_lgas, geo_localities TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_geography_aliases TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_categories TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_products TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_product_variants TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_media TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_product_media TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_price_lists TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_prices TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_availability TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_storefront_catalogue TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_delivery_zones TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_delivery_zone_areas TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_delivery_slots TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_collection_points TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_customers TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_customer_storefronts TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_policy_versions TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_consents TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_quotes TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_quote_lines TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_orders TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON commerce_order_lines TO bomi_app;
GRANT SELECT, INSERT ON commerce_order_events TO bomi_app;

ALTER TABLE commerce_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefronts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_request_nonces ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_rate_limit_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE geo_countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE geo_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE geo_lgas ENABLE ROW LEVEL SECURITY;
ALTER TABLE geo_localities ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_geography_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_product_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_price_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_zone_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_collection_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_customer_storefronts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_quote_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce_order_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE commerce_permission_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefronts FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_domains FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_capabilities FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_credentials FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_request_nonces FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_rate_limit_counters FORCE ROW LEVEL SECURITY;
ALTER TABLE geo_countries FORCE ROW LEVEL SECURITY;
ALTER TABLE geo_states FORCE ROW LEVEL SECURITY;
ALTER TABLE geo_lgas FORCE ROW LEVEL SECURITY;
ALTER TABLE geo_localities FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_geography_aliases FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_categories FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_products FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_product_variants FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_media FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_product_media FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_price_lists FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_prices FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_availability FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_storefront_catalogue FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_zones FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_zone_areas FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_delivery_slots FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_collection_points FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_customers FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_customer_storefronts FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_policy_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_consents FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_quotes FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_quote_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_orders FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_order_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE commerce_order_events FORCE ROW LEVEL SECURITY;

-- Commerce grant administration.
CREATE POLICY commerce_permission_grants_select ON commerce_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY commerce_permission_grants_insert ON commerce_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY commerce_permission_grants_update ON commerce_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );

-- Storefront registry.
CREATE POLICY commerce_storefronts_select ON commerce_storefronts
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.order.read')
      ))
    OR (
      id = bomi.current_storefront_id()
      AND tenant_id = bomi.current_tenant_id()
      AND status = 'active'
      AND publication_state = 'published'
    )
  );
CREATE POLICY commerce_storefronts_insert ON commerce_storefronts
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefronts_update ON commerce_storefronts
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
  );

CREATE POLICY commerce_storefront_domains_select ON commerce_storefront_domains
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefront_domains_insert ON commerce_storefront_domains
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefront_domains_update ON commerce_storefront_domains
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );

CREATE POLICY commerce_storefront_capabilities_select ON commerce_storefront_capabilities
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.read')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.order.read')
      ))
    OR (storefront_id = bomi.current_storefront_id() AND tenant_id = bomi.current_tenant_id())
  );
CREATE POLICY commerce_storefront_capabilities_insert ON commerce_storefront_capabilities
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefront_capabilities_update ON commerce_storefront_capabilities
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );

CREATE POLICY commerce_storefront_credentials_select ON commerce_storefront_credentials
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefront_credentials_insert ON commerce_storefront_credentials
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_storefront_credentials_update ON commerce_storefront_credentials
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
  );

-- Shared canonical geography is readable reference data. Nonces and counters have no direct grants.
CREATE POLICY geo_countries_select ON geo_countries FOR SELECT TO bomi_app USING (true);
CREATE POLICY geo_states_select ON geo_states FOR SELECT TO bomi_app USING (true);
CREATE POLICY geo_lgas_select ON geo_lgas FOR SELECT TO bomi_app USING (true);
CREATE POLICY geo_localities_select ON geo_localities FOR SELECT TO bomi_app USING (true);

CREATE POLICY commerce_geography_aliases_select ON commerce_geography_aliases
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_business_write_allowed(business_id, 'commerce.delivery.write')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    )
  );
CREATE POLICY commerce_geography_aliases_insert ON commerce_geography_aliases
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.delivery.write')
  );
CREATE POLICY commerce_geography_aliases_update ON commerce_geography_aliases
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.delivery.write')
  );

-- Catalogue.
CREATE POLICY commerce_categories_select ON commerce_categories
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read'))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND status = 'active'
      AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    )
  );
CREATE POLICY commerce_categories_insert ON commerce_categories
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.write')
  );
CREATE POLICY commerce_categories_update ON commerce_categories
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.write')
  );

CREATE POLICY commerce_products_select ON commerce_products
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read'))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_product_published(bomi.current_storefront_id(), id)
    )
  );
CREATE POLICY commerce_products_insert ON commerce_products
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.write')
  );
CREATE POLICY commerce_products_update ON commerce_products
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.write')
  );

CREATE POLICY commerce_product_variants_select ON commerce_product_variants
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_variant_write_allowed(id, 'commerce.catalogue.read'))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_variant_published(bomi.current_storefront_id(), id)
    )
  );
CREATE POLICY commerce_product_variants_insert ON commerce_product_variants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_product_write_allowed(product_id, 'commerce.catalogue.write')
  );
CREATE POLICY commerce_product_variants_update ON commerce_product_variants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_product_write_allowed(product_id, 'commerce.catalogue.write')
  );

CREATE POLICY commerce_media_select ON commerce_media
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_business_write_allowed(business_id, 'commerce.media.write')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_media_visible(bomi.current_storefront_id(), id)
    )
  );
CREATE POLICY commerce_media_insert ON commerce_media
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.media.write')
  );
CREATE POLICY commerce_media_update ON commerce_media
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.media.write')
  );

CREATE POLICY commerce_product_media_select ON commerce_product_media
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_product_write_allowed(product_id, 'commerce.catalogue.read')
        OR bomi.commerce_product_write_allowed(product_id, 'commerce.media.write')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_product_published(bomi.current_storefront_id(), product_id)
      AND bomi.storefront_media_visible(bomi.current_storefront_id(), media_id)
    )
  );
CREATE POLICY commerce_product_media_insert ON commerce_product_media
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_product_write_allowed(product_id, 'commerce.media.write')
  );
CREATE POLICY commerce_product_media_update ON commerce_product_media
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_product_write_allowed(product_id, 'commerce.media.write')
  );

CREATE POLICY commerce_price_lists_select ON commerce_price_lists
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_business_write_allowed(business_id, 'commerce.price.write')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_price_list_visible(bomi.current_storefront_id(), id)
    )
  );
CREATE POLICY commerce_price_lists_insert ON commerce_price_lists
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.price.write')
  );
CREATE POLICY commerce_price_lists_update ON commerce_price_lists
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.price.write')
  );

CREATE POLICY commerce_prices_select ON commerce_prices
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_variant_write_allowed(variant_id, 'commerce.price.write')
        OR bomi.commerce_variant_write_allowed(variant_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_variant_published(bomi.current_storefront_id(), variant_id)
      AND bomi.storefront_price_list_visible(bomi.current_storefront_id(), price_list_id)
    )
  );
CREATE POLICY commerce_prices_insert ON commerce_prices
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_price_list_write_allowed(price_list_id, 'commerce.price.write')
  );
CREATE POLICY commerce_prices_update ON commerce_prices
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_price_list_write_allowed(price_list_id, 'commerce.price.write')
  );

CREATE POLICY commerce_availability_select ON commerce_availability
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_variant_write_allowed(variant_id, 'commerce.availability.write')
        OR bomi.commerce_variant_write_allowed(variant_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_variant_published(bomi.current_storefront_id(), variant_id)
    )
  );
CREATE POLICY commerce_availability_insert ON commerce_availability
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_variant_write_allowed(variant_id, 'commerce.availability.write')
  );
CREATE POLICY commerce_availability_update ON commerce_availability
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_variant_write_allowed(variant_id, 'commerce.availability.write')
  );

CREATE POLICY commerce_storefront_catalogue_select ON commerce_storefront_catalogue
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.publish')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.read')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND storefront_id = bomi.current_storefront_id()
      AND status = 'published'
      AND bomi.storefront_product_published(storefront_id, product_id)
    )
  );
CREATE POLICY commerce_storefront_catalogue_insert ON commerce_storefront_catalogue
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.publish')
  );
CREATE POLICY commerce_storefront_catalogue_update ON commerce_storefront_catalogue
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.catalogue.publish')
  );

-- Delivery.
CREATE POLICY commerce_delivery_zones_select ON commerce_delivery_zones
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.order.read')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_delivery_zone_visible(bomi.current_storefront_id(), id)
    )
  );
CREATE POLICY commerce_delivery_zones_insert ON commerce_delivery_zones
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
  );
CREATE POLICY commerce_delivery_zones_update ON commerce_delivery_zones
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
  );

CREATE POLICY commerce_delivery_zone_areas_select ON commerce_delivery_zone_areas
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
        OR bomi.commerce_zone_write_allowed(zone_id, 'commerce.order.read')
        OR bomi.commerce_zone_write_allowed(zone_id, 'commerce.storefront.write')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND bomi.storefront_delivery_zone_visible(bomi.current_storefront_id(), zone_id)
    )
  );
CREATE POLICY commerce_delivery_zone_areas_insert ON commerce_delivery_zone_areas
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
  );
CREATE POLICY commerce_delivery_zone_areas_update ON commerce_delivery_zone_areas
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
  );

CREATE POLICY commerce_delivery_slots_select ON commerce_delivery_slots
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
        OR bomi.commerce_zone_write_allowed(zone_id, 'commerce.order.read')
        OR bomi.commerce_zone_write_allowed(zone_id, 'commerce.storefront.write')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND status = 'active'
      AND bomi.storefront_delivery_zone_visible(bomi.current_storefront_id(), zone_id)
    )
  );
CREATE POLICY commerce_delivery_slots_insert ON commerce_delivery_slots
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
  );
CREATE POLICY commerce_delivery_slots_update ON commerce_delivery_slots
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_zone_write_allowed(zone_id, 'commerce.delivery.write')
  );

CREATE POLICY commerce_collection_points_select ON commerce_collection_points
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.order.read')
        OR bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.storefront.write')
      ))
    OR (
      tenant_id = bomi.current_tenant_id()
      AND storefront_id = bomi.current_storefront_id()
      AND status = 'active'
    )
  );
CREATE POLICY commerce_collection_points_insert ON commerce_collection_points
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
  );
CREATE POLICY commerce_collection_points_update ON commerce_collection_points
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_storefront_write_allowed(storefront_id, 'commerce.delivery.write')
  );

-- Customer, policy and consent records.
CREATE POLICY commerce_customers_select ON commerce_customers
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.read')
  );
CREATE POLICY commerce_customers_insert ON commerce_customers
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  );
CREATE POLICY commerce_customers_update ON commerce_customers
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  );

CREATE POLICY commerce_customer_storefronts_select ON commerce_customer_storefronts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_customers AS customer
      WHERE customer.id = commerce_customer_storefronts.customer_id
        AND customer.tenant_id = commerce_customer_storefronts.tenant_id
        AND bomi.commerce_business_write_allowed(customer.business_id, 'commerce.order.read')
    )
  );
CREATE POLICY commerce_customer_storefronts_insert ON commerce_customer_storefronts
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_customers AS customer
      WHERE customer.id = commerce_customer_storefronts.customer_id
        AND customer.tenant_id = commerce_customer_storefronts.tenant_id
        AND bomi.commerce_business_write_allowed(customer.business_id, 'commerce.order.manage')
    )
  );

CREATE POLICY commerce_policy_versions_select ON commerce_policy_versions
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id)
      AND tenant_id = bomi.current_tenant_id()
      AND (
        bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
        OR bomi.commerce_business_write_allowed(business_id, 'commerce.order.read')
      ))
    OR (tenant_id = bomi.current_tenant_id() AND bomi.storefront_policy_visible(id))
  );
CREATE POLICY commerce_policy_versions_insert ON commerce_policy_versions
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
  );
CREATE POLICY commerce_policy_versions_update ON commerce_policy_versions
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.storefront.write')
  );

CREATE POLICY commerce_consents_select ON commerce_consents
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_customers AS customer
      WHERE customer.id = commerce_consents.customer_id
        AND customer.tenant_id = commerce_consents.tenant_id
        AND bomi.commerce_business_write_allowed(customer.business_id, 'commerce.order.read')
    )
  );
CREATE POLICY commerce_consents_insert ON commerce_consents
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND storefront_id = bomi.current_storefront_id()
    AND bomi.storefront_customer_belongs(customer_id, bomi.current_storefront_id())
    AND bomi.storefront_policy_visible(policy_version_id)
    AND EXISTS (
      SELECT 1 FROM commerce_policy_versions AS policy
      WHERE policy.id = commerce_consents.policy_version_id
        AND policy.policy_type = commerce_consents.consent_type
    )
  );
CREATE POLICY commerce_consents_update ON commerce_consents
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_customer_write_allowed(customer_id, 'commerce.order.manage')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_customer_write_allowed(customer_id, 'commerce.order.manage')
  );

-- Quotes and orders. Public rows are bound to the authenticated storefront. The application
-- additionally requires the high-entropy guest token for order tracking; the reference alone is not authority.
CREATE POLICY commerce_quotes_select ON commerce_quotes
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.read'))
    OR (tenant_id = bomi.current_tenant_id() AND storefront_id = bomi.current_storefront_id())
  );
CREATE POLICY commerce_quotes_insert ON commerce_quotes
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND storefront_id = bomi.current_storefront_id()
    AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    AND (customer_id IS NULL OR bomi.storefront_customer_belongs(customer_id, bomi.current_storefront_id()))
    AND (delivery_zone_id IS NULL OR bomi.storefront_delivery_zone_visible(bomi.current_storefront_id(), delivery_zone_id))
    AND (delivery_slot_id IS NULL OR bomi.storefront_slot_visible(bomi.current_storefront_id(), delivery_slot_id))
    AND (collection_point_id IS NULL OR bomi.storefront_collection_point_visible(bomi.current_storefront_id(), collection_point_id))
  );
CREATE POLICY commerce_quotes_update ON commerce_quotes
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  );

CREATE POLICY commerce_quote_lines_select ON commerce_quote_lines
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id()
      AND EXISTS (
        SELECT 1 FROM commerce_quotes AS quote
        WHERE quote.id = commerce_quote_lines.quote_id
          AND quote.tenant_id = commerce_quote_lines.tenant_id
          AND bomi.commerce_business_write_allowed(quote.business_id, 'commerce.order.read')
      ))
    OR (tenant_id = bomi.current_tenant_id() AND bomi.storefront_quote_visible(quote_id))
  );
CREATE POLICY commerce_quote_lines_insert ON commerce_quote_lines
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND bomi.storefront_quote_visible(quote_id)
    AND bomi.storefront_product_published(bomi.current_storefront_id(), product_id)
    AND bomi.storefront_variant_published(bomi.current_storefront_id(), variant_id)
  );
CREATE POLICY commerce_quote_lines_update ON commerce_quote_lines
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_quotes AS quote
      WHERE quote.id = commerce_quote_lines.quote_id
        AND quote.tenant_id = commerce_quote_lines.tenant_id
        AND bomi.commerce_business_write_allowed(quote.business_id, 'commerce.order.manage')
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_quotes AS quote
      WHERE quote.id = commerce_quote_lines.quote_id
        AND quote.tenant_id = commerce_quote_lines.tenant_id
        AND bomi.commerce_business_write_allowed(quote.business_id, 'commerce.order.manage')
    )
  );

CREATE POLICY commerce_orders_select ON commerce_orders
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id()
      AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.read'))
    OR (tenant_id = bomi.current_tenant_id() AND storefront_id = bomi.current_storefront_id())
  );
CREATE POLICY commerce_orders_insert ON commerce_orders
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND storefront_id = bomi.current_storefront_id()
    AND business_id = bomi.storefront_business_id(bomi.current_storefront_id())
    AND bomi.storefront_customer_belongs(customer_id, bomi.current_storefront_id())
    AND (quote_id IS NULL OR bomi.storefront_quote_visible(quote_id))
    AND (delivery_zone_id IS NULL OR bomi.storefront_delivery_zone_visible(bomi.current_storefront_id(), delivery_zone_id))
    AND (delivery_slot_id IS NULL OR bomi.storefront_slot_visible(bomi.current_storefront_id(), delivery_slot_id))
    AND (collection_point_id IS NULL OR bomi.storefront_collection_point_visible(bomi.current_storefront_id(), collection_point_id))
  );
CREATE POLICY commerce_orders_update ON commerce_orders
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.commerce_business_write_allowed(business_id, 'commerce.order.manage')
  );

CREATE POLICY commerce_order_lines_select ON commerce_order_lines
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id()
      AND EXISTS (
        SELECT 1 FROM commerce_orders AS customer_order
        WHERE customer_order.id = commerce_order_lines.order_id
          AND customer_order.tenant_id = commerce_order_lines.tenant_id
          AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.order.read')
      ))
    OR (tenant_id = bomi.current_tenant_id() AND bomi.storefront_order_visible(order_id))
  );
CREATE POLICY commerce_order_lines_insert ON commerce_order_lines
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND bomi.storefront_order_visible(order_id)
    AND bomi.storefront_product_published(bomi.current_storefront_id(), product_id)
    AND bomi.storefront_variant_published(bomi.current_storefront_id(), variant_id)
  );
CREATE POLICY commerce_order_lines_update ON commerce_order_lines
  FOR UPDATE TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_orders AS customer_order
      WHERE customer_order.id = commerce_order_lines.order_id
        AND customer_order.tenant_id = commerce_order_lines.tenant_id
        AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.order.manage')
    )
  )
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM commerce_orders AS customer_order
      WHERE customer_order.id = commerce_order_lines.order_id
        AND customer_order.tenant_id = commerce_order_lines.tenant_id
        AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.order.manage')
    )
  );

CREATE POLICY commerce_order_events_select ON commerce_order_events
  FOR SELECT TO bomi_app
  USING (
    (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id()
      AND EXISTS (
        SELECT 1 FROM commerce_orders AS customer_order
        WHERE customer_order.id = commerce_order_events.order_id
          AND customer_order.tenant_id = commerce_order_events.tenant_id
          AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.order.read')
      ))
    OR (tenant_id = bomi.current_tenant_id() AND bomi.storefront_order_visible(order_id))
  );
CREATE POLICY commerce_order_events_insert ON commerce_order_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    tenant_id = bomi.current_tenant_id()
    AND bomi.storefront_order_visible(order_id)
    AND actor_type = 'customer'
    AND actor_id = (
      SELECT customer_order.customer_id
      FROM commerce_orders AS customer_order
      WHERE customer_order.id = commerce_order_events.order_id
        AND customer_order.tenant_id = commerce_order_events.tenant_id
    )
  );
CREATE POLICY commerce_order_events_insert_operator ON commerce_order_events
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND actor_type = 'operator'
    AND actor_id = bomi.current_user_account_id()
    AND EXISTS (
      SELECT 1 FROM commerce_orders AS customer_order
      WHERE customer_order.id = commerce_order_events.order_id
        AND customer_order.tenant_id = commerce_order_events.tenant_id
        AND bomi.commerce_business_write_allowed(customer_order.business_id, 'commerce.order.manage')
    )
  );
