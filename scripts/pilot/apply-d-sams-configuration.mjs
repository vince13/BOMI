#!/usr/bin/env node
/**
 * Apply D Sams (or any pilot) configuration from JSON via existing APIs.
 * Idempotent: hydrates IDs from operational reads before POST; skips satisfied steps.
 *
 * Usage:
 *   node scripts/pilot/apply-d-sams-configuration.mjs [path-to-json]
 *   node scripts/pilot/apply-d-sams-configuration.mjs --only=recipe-lines [path]
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const only = onlyArg?.slice("--only=".length);
const configPath =
  process.argv.find((a) => !a.startsWith("--") && a.endsWith(".json")) ??
  path.join(root, "docs/pilot/d-sams-configuration.local.json");

const config = JSON.parse(readFileSync(configPath, "utf8"));
const scope = config.scope;
if (!scope?.scopeType || !scope?.scopeId) {
  console.error("config.scope.scopeType and scopeId required");
  process.exit(2);
}

const FORBIDDEN_PRODUCTION_TENANTS = new Set([
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "a0190180-0000-4000-8000-000000000001",
]);
const FORBIDDEN_PRODUCTION_BUSINESSES = new Set(["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab"]);
if (process.env.DSAMS_PRODUCTION_MODE === "1") {
  const tid = config.tenantId;
  if (!tid || FORBIDDEN_PRODUCTION_TENANTS.has(tid)) {
    console.error("DSAMS_PRODUCTION_MODE=1: config.tenantId must be a new D Sams tenant (not assurance/pilot)");
    process.exit(2);
  }
  if (FORBIDDEN_PRODUCTION_BUSINESSES.has(scope.scopeId)) {
    console.error("DSAMS_PRODUCTION_MODE=1: scope.scopeId must not be the assurance business UUID");
    process.exit(2);
  }
}

const env = {};
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (v) env[t.slice(0, i)] = v;
}

const api = (process.env.BOMI_API_URL ?? env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(
  /\/$/,
  "",
);
const tenant = config.tenantId ?? process.env.HOSTED_SEED_TENANT ?? env.HOSTED_SEED_TENANT;

let mintSubject =
  process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ?? env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ?? "";
if (process.env.DSAMS_PRODUCTION_MODE === "1") {
  const statePath = path.join(root, ".local/d-sams-provision-state.json");
  if (existsSync(statePath)) {
    try {
      const st = JSON.parse(readFileSync(statePath, "utf8"));
      if (!config.tenantId || st.tenantId === config.tenantId) {
        mintSubject = st.submitterSubject ?? st.operatorSubject ?? mintSubject;
      }
    } catch {
      /* noop */
    }
  }
}
if (!mintSubject) mintSubject = "66666666-6666-4666-8666-666666666666";

let jwt = process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim() ?? env.HOSTED_ASSURANCE_ADMIN_JWT?.trim();
if (!jwt) {
  const mintOut = execFileSync(
    "node",
    ["scripts/hosted/mint-operator-hs256-jwt.mjs", mintSubject],
    {
      env: {
        ...process.env,
        SUPABASE_JWT_SECRET: env.SUPABASE_JWT_SECRET,
        SUPABASE_JWT_ISSUER: env.SUPABASE_JWT_ISSUER,
        SUPABASE_JWT_AUDIENCE: env.SUPABASE_JWT_AUDIENCE,
      },
      encoding: "utf8",
      cwd: root,
    },
  );
  jwt = mintOut.split("\n").find((l) => l.startsWith("token="))?.slice(6);
}
if (!jwt) {
  console.error("JWT required");
  process.exit(2);
}

const headers = {
  authorization: `Bearer ${jwt}`,
  "content-type": "application/json",
  "x-tenant-id": tenant,
};

async function getList(apiPath) {
  const res = await fetch(`${api}${apiPath}`, { headers });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  const rows = Array.isArray(json) ? json : (json?.data ?? []);
  return { status: res.status, rows };
}

async function post(apiPath, body) {
  const res = await fetch(`${api}${apiPath}`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      scopeType: scope.scopeType,
      scopeId: scope.scopeId,
      ...body,
    }),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { status: res.status, json };
}

const maps = { itemsBySku: new Map(), productsByCode: new Map(), menusByCode: new Map(), locationsByCode: new Map() };
const log = [];

function qtyString(value) {
  const s = String(value).trim();
  if (!/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,4})?$/.test(s)) {
    throw new Error(`invalid quantity for API: ${value}`);
  }
  if (Number(s) <= 0) throw new Error(`quantity must be positive: ${value}`);
  return s;
}

async function hydrateFromHosted() {
  const [locs, items, products, menus, menuProducts, recipeLines] = await Promise.all([
    getList("/api/v1/operational/inventory/locations"),
    getList("/api/v1/operational/inventory/items"),
    getList("/api/v1/operational/fb/products"),
    getList("/api/v1/operational/fb/menus"),
    getList("/api/v1/operational/fb/menu-products"),
    getList("/api/v1/operational/fb/recipe-lines"),
  ]);

  for (const loc of config.inventoryLocations ?? []) {
    const hit = locs.rows.find((r) => String(r.name ?? "").includes(loc.name));
    if (hit?.id) maps.locationsByCode.set(loc.code, hit.id);
  }
  for (const item of config.inventoryItems ?? []) {
    const hit = items.rows.find(
      (r) => String(r.name ?? "").includes(item.sku) || String(r.name ?? "").includes(item.name),
    );
    if (hit?.id) maps.itemsBySku.set(item.sku ?? item.name, hit.id);
  }
  for (const product of config.fbProducts ?? []) {
    const code = product.code ?? product.name;
    const hit = products.rows.find((r) => String(r.name ?? "").includes(code));
    if (hit?.id) maps.productsByCode.set(code, hit.id);
  }
  for (const menu of config.fbMenus ?? []) {
    const code = menu.code ?? menu.name;
    const hit = menus.rows.find((r) => String(r.name ?? "").includes(code));
    if (hit?.id) maps.menusByCode.set(code, hit.id);
  }

  return { menuProducts: menuProducts.rows, recipeLines: recipeLines.rows };
}

function recipeLineExists(recipeLines, productId, itemId) {
  return recipeLines.some(
    (r) => String(r.product_id) === String(productId) && String(r.item_id) === String(itemId),
  );
}

const existing = await hydrateFromHosted();

const steps = {
  locations: async () => {
    for (const loc of config.inventoryLocations ?? []) {
      if (maps.locationsByCode.has(loc.code)) {
        log.push({ step: "location", code: loc.code, status: "skipped", reason: "exists" });
        continue;
      }
      const r = await post("/api/v1/business-control/inventory/locations", { name: loc.name });
      if (r.status === 201 && r.json?.id) maps.locationsByCode.set(loc.code, r.json.id);
      log.push({ step: "location", code: loc.code, status: r.status, id: r.json?.id, error: r.json });
    }
  },
  items: async () => {
    for (const item of config.inventoryItems ?? []) {
      if (maps.itemsBySku.has(item.sku ?? item.name)) {
        log.push({ step: "inventory_item", sku: item.sku, status: "skipped", reason: "exists" });
        continue;
      }
      const label = item.sku ? `${item.sku} — ${item.name}` : item.name;
      const r = await post("/api/v1/business-control/inventory/items", { name: label });
      if (r.status === 201 && r.json?.id) maps.itemsBySku.set(item.sku ?? item.name, r.json.id);
      log.push({ step: "inventory_item", sku: item.sku, status: r.status, id: r.json?.id, error: r.json });
    }
  },
  products: async () => {
    for (const product of config.fbProducts ?? []) {
      const code = product.code ?? product.name;
      if (maps.productsByCode.has(code)) {
        log.push({ step: "fb_product", code: product.code, status: "skipped", reason: "exists" });
        continue;
      }
      const itemId = product.inventorySku ? maps.itemsBySku.get(product.inventorySku) : undefined;
      const r = await post("/api/v1/food-and-beverage/products", {
        name: product.code ? `${product.code} — ${product.name}` : product.name,
        inventoryItemId: itemId ?? null,
      });
      if (r.status === 201 && r.json?.id) maps.productsByCode.set(code, r.json.id);
      log.push({ step: "fb_product", code: product.code, status: r.status, id: r.json?.id, error: r.json });
    }
  },
  menus: async () => {
    for (const menu of config.fbMenus ?? []) {
      const code = menu.code ?? menu.name;
      if (maps.menusByCode.has(code)) {
        log.push({ step: "fb_menu", code: menu.code, status: "skipped", reason: "exists" });
        continue;
      }
      const r = await post("/api/v1/food-and-beverage/menus", {
        name: menu.code ? `${menu.code} — ${menu.name}` : menu.name,
      });
      if (r.status === 201 && r.json?.id) maps.menusByCode.set(code, r.json.id);
      log.push({ step: "fb_menu", code: menu.code, status: r.status, id: r.json?.id, error: r.json });
    }
  },
  menuProducts: async () => {
    const { rows: links } = await getList("/api/v1/operational/fb/menu-products");
    for (const link of config.menuProductLinks ?? []) {
      const menuId = maps.menusByCode.get(link.menuCode);
      const productId = maps.productsByCode.get(link.productCode);
      if (!menuId || !productId) {
        log.push({ step: "menu_product", ok: false, reason: "missing ids", link });
        continue;
      }
      if (links.some((l) => String(l.menu_id) === String(menuId) && String(l.product_id) === String(productId))) {
        log.push({ step: "menu_product", status: "skipped", reason: "exists", menuCode: link.menuCode });
        continue;
      }
      const r = await post("/api/v1/food-and-beverage/menu-products", { menuId, productId });
      log.push({
        step: "menu_product",
        status: r.status,
        menuCode: link.menuCode,
        productCode: link.productCode,
        error: r.json,
      });
    }
  },
  recipeLines: async () => {
    let { rows: recipeLines } = await getList("/api/v1/operational/fb/recipe-lines");
    for (const recipe of config.recipes ?? []) {
      const productId = maps.productsByCode.get(recipe.productCode);
      if (!productId) {
        log.push({ step: "recipe_line", productCode: recipe.productCode, status: "skipped", reason: "no product id" });
        continue;
      }
      for (const line of recipe.lines ?? []) {
        const itemId = maps.itemsBySku.get(line.itemSku);
        if (!itemId) {
          log.push({ step: "recipe_line", itemSku: line.itemSku, status: "skipped", reason: "no item id" });
          continue;
        }
        if (recipeLineExists(recipeLines, productId, itemId)) {
          log.push({
            step: "recipe_line",
            productCode: recipe.productCode,
            itemSku: line.itemSku,
            status: "skipped",
            reason: "exists",
          });
          continue;
        }
        const r = await post("/api/v1/food-and-beverage/recipe-lines", {
          productId,
          itemId,
          quantity: qtyString(line.quantity),
        });
        if (r.status === 201) {
          recipeLines.push({ product_id: productId, item_id: itemId });
        }
        log.push({
          step: "recipe_line",
          productCode: recipe.productCode,
          itemSku: line.itemSku,
          status: r.status,
          error: r.status >= 400 ? r.json : undefined,
        });
      }
    }
  },
};

const order = ["locations", "items", "products", "menus", "menuProducts", "recipeLines"];
const onlyStep = only === "recipe-lines" ? "recipeLines" : only;
const runList = onlyStep ? [onlyStep] : order;
for (const step of runList) {
  if (steps[step]) await steps[step]();
}

const failed = log.filter((e) => typeof e.status === "number" && e.status >= 400).length;
console.log(JSON.stringify({ event: failed ? "d_sams_apply_partial" : "d_sams_apply_ok", failed, only, log }, null, 2));
process.exit(failed ? 1 : 0);