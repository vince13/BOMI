import { apiGet, type ApiResult } from "./api.server";
import { canAny, listNodes, listPermissions, type NodeChoice } from "./organisation.server";
import type { EffectivePermission } from "./organisation.server";
import { enrichRowLabels, labelMap } from "./display-rows";
import type { JsonRecord } from "./records";

export type FbWorkspace = {
  nodes: NodeChoice[];
  permissions: EffectivePermission[];
  permissionsResult: Awaited<ReturnType<typeof listPermissions>>;
  products: ApiResult<JsonRecord[]>;
  recipes: ApiResult<JsonRecord[]>;
  menus: ApiResult<JsonRecord[]>;
  menuProducts: ApiResult<JsonRecord[]>;
  orders: ApiResult<JsonRecord[]>;
  orderLines: ApiResult<JsonRecord[]>;
  production: ApiResult<JsonRecord[]>;
  consumptions: ApiResult<JsonRecord[]>;
  waste: ApiResult<JsonRecord[]>;
  settlements: ApiResult<JsonRecord[]>;
  dispatches: ApiResult<JsonRecord[]>;
  returns: ApiResult<JsonRecord[]>;
  items: ApiResult<JsonRecord[]>;
  locations: ApiResult<JsonRecord[]>;
  accounts: ApiResult<JsonRecord[]>;
  evidence: ApiResult<JsonRecord[]>;
  catalogue: boolean;
  service: boolean;
  productionAllowed: boolean;
  wasteAllowed: boolean;
  settlementAllowed: boolean;
  dispatchAllowed: boolean;
  returnAllowed: boolean;
  display: {
    products: ApiResult<JsonRecord[]>;
    recipes: ApiResult<JsonRecord[]>;
    menuProducts: ApiResult<JsonRecord[]>;
    orderLines: ApiResult<JsonRecord[]>;
    production: ApiResult<JsonRecord[]>;
    consumptions: ApiResult<JsonRecord[]>;
    waste: ApiResult<JsonRecord[]>;
    settlements: ApiResult<JsonRecord[]>;
    dispatches: ApiResult<JsonRecord[]>;
    returns: ApiResult<JsonRecord[]>;
  };
  stats: {
    productCount: number;
    menuCount: number;
    openOrderCount: number;
    settledOrderCount: number;
    productionBatchCount: number;
    wasteEventCount: number;
  };
};

export async function loadFbWorkspace(): Promise<FbWorkspace> {
  const [
    nodes,
    permissionsResult,
    products,
    recipes,
    menus,
    menuProducts,
    orders,
    orderLines,
    production,
    consumptions,
    waste,
    settlements,
    dispatches,
    returns,
    items,
    locations,
    accounts,
    evidence,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/products"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/recipe-lines"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/menus"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/menu-products"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/service-orders"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/service-lines"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/production"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/production-consumptions"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/waste"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/settlements"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/dispatches"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/returns"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
    apiGet<JsonRecord[]>("/api/v1/operational/finance/ledger-accounts"),
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
  ]);

  const p = permissionsResult.ok ? permissionsResult.data : [];
  const productMap = products.ok ? labelMap(products.data, "id", ["name"]) : new Map();
  const itemMap = items.ok ? labelMap(items.data, "id", ["name", "sku"]) : new Map();
  const menuMap = menus.ok ? labelMap(menus.data, "id", ["name"]) : new Map();
  const locationMap = locations.ok ? labelMap(locations.data, "id", ["name"]) : new Map();
  const orderMap = orders.ok
    ? labelMap(orders.data, "id", ["description"])
    : new Map();

  const enrich = (rows: JsonRecord[], specs: Parameters<typeof enrichRowLabels>[1]) =>
    enrichRowLabels(rows, specs);

  const settledOrderIds = new Set(
    settlements.ok ? settlements.data.map((r) => String(r.order_id)) : [],
  );
  const openOrderCount =
    orders.ok ? orders.data.filter((o) => !settledOrderIds.has(String(o.id))).length : 0;

  const catalogue = canAny(p, "food_and_beverage.manage_catalogue", nodes);
  const service = canAny(p, "food_and_beverage.record_service", nodes);
  const productionAllowed =
    canAny(p, "food_and_beverage.manage_production", nodes) &&
    canAny(p, "inventory.move", nodes) &&
    canAny(p, "inventory.adjust", nodes);
  const wasteAllowed =
    canAny(p, "food_and_beverage.record_waste", nodes) && canAny(p, "inventory.adjust", nodes);
  const settlementAllowed = service && canAny(p, "finance.post", nodes);
  const dispatchAllowed = canAny(p, "food_and_beverage.record_dispatch", nodes);
  const returnAllowed = canAny(p, "food_and_beverage.record_return", nodes);

  return {
    nodes,
    permissions: p,
    permissionsResult,
    products,
    recipes,
    menus,
    menuProducts,
    orders,
    orderLines,
    production,
    consumptions,
    waste,
    settlements,
    dispatches,
    returns,
    items,
    locations,
    accounts,
    evidence,
    catalogue,
    service,
    productionAllowed,
    wasteAllowed,
    settlementAllowed,
    dispatchAllowed,
    returnAllowed,
    display: {
      products: products.ok ? { ok: true as const, data: products.data } : products,
      recipes: recipes.ok
        ? {
            ok: true as const,
            data: enrich(recipes.data, [
              { sourceKey: "product_id", targetKey: "product_label", lookup: productMap },
              { sourceKey: "item_id", targetKey: "ingredient_label", lookup: itemMap },
            ]),
          }
        : recipes,
      menuProducts: menuProducts.ok
        ? {
            ok: true as const,
            data: enrich(menuProducts.data, [
              { sourceKey: "menu_id", targetKey: "menu_label", lookup: menuMap },
              { sourceKey: "product_id", targetKey: "product_label", lookup: productMap },
            ]),
          }
        : menuProducts,
      orderLines: orderLines.ok
        ? {
            ok: true as const,
            data: enrich(orderLines.data, [
              { sourceKey: "order_id", targetKey: "order_label", lookup: orderMap },
              { sourceKey: "product_id", targetKey: "product_label", lookup: productMap },
            ]),
          }
        : orderLines,
      production: production.ok
        ? {
            ok: true as const,
            data: enrich(production.data, [
              { sourceKey: "product_id", targetKey: "product_label", lookup: productMap },
              { sourceKey: "location_id", targetKey: "location_label", lookup: locationMap },
            ]),
          }
        : production,
      consumptions: consumptions.ok
        ? {
            ok: true as const,
            data: enrich(consumptions.data, [
              { sourceKey: "item_id", targetKey: "ingredient_label", lookup: itemMap },
            ]),
          }
        : consumptions,
      waste: waste.ok
        ? {
            ok: true as const,
            data: enrich(waste.data, [
              { sourceKey: "item_id", targetKey: "item_label", lookup: itemMap },
              { sourceKey: "location_id", targetKey: "location_label", lookup: locationMap },
            ]),
          }
        : waste,
      settlements: settlements.ok
        ? {
            ok: true as const,
            data: enrich(settlements.data, [
              { sourceKey: "order_id", targetKey: "order_label", lookup: orderMap },
            ]),
          }
        : settlements,
      dispatches: dispatches.ok
        ? {
            ok: true as const,
            data: enrich(dispatches.data, [
              { sourceKey: "order_id", targetKey: "order_label", lookup: orderMap },
            ]),
          }
        : dispatches,
      returns: returns.ok
        ? {
            ok: true as const,
            data: enrich(returns.data, [
              { sourceKey: "order_id", targetKey: "order_label", lookup: orderMap },
            ]),
          }
        : returns,
    },
    stats: {
      productCount: products.ok ? products.data.length : 0,
      menuCount: menus.ok ? menus.data.length : 0,
      openOrderCount,
      settledOrderCount: settlements.ok ? settlements.data.length : 0,
      productionBatchCount: production.ok ? production.data.length : 0,
      wasteEventCount: waste.ok ? waste.data.length : 0,
    },
  };
}