#!/usr/bin/env node
/** Read-only pilot configuration inventory at assurance business scope (no writes). */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const configPath =
  process.argv[2] ??
  path.join(root, "docs/pilot/d-sams-configuration.local.json");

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
const tenant =
  JSON.parse(readFileSync(configPath, "utf8")).tenantId ??
  process.env.HOSTED_SEED_TENANT ??
  env.HOSTED_SEED_TENANT;

const configEarly = JSON.parse(readFileSync(configPath, "utf8"));
let mintSubject =
  process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ?? env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ?? "";
if (!mintSubject) {
  const statePath = path.join(root, ".local/d-sams-provision-state.json");
  if (existsSync(statePath)) {
    try {
      const st = JSON.parse(readFileSync(statePath, "utf8"));
      if (st.tenantId === configEarly.tenantId) {
        mintSubject = st.submitterSubject ?? st.operatorSubject ?? "";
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

const headers = { authorization: `Bearer ${jwt}`, "x-tenant-id": tenant };

async function getList(apiPath) {
  const res = await fetch(`${api}${apiPath}`, { headers });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  const rows = Array.isArray(body) ? body : (body?.data ?? []);
  return { status: res.status, rows };
}

const paths = [
  "/api/v1/operational/inventory/locations",
  "/api/v1/operational/inventory/items",
  "/api/v1/operational/fb/products",
  "/api/v1/operational/fb/menus",
  "/api/v1/operational/fb/menu-products",
  "/api/v1/operational/fb/recipe-lines",
];

const inventory = {};
for (const p of paths) {
  inventory[p] = await getList(p);
}

const config = JSON.parse(readFileSync(configPath, "utf8"));
const scope = config.scope;

function matchPilot(rows, kind) {
  if (kind === "locations") {
    return (config.inventoryLocations ?? []).map((loc) => ({
      code: loc.code,
      found: rows.some((r) => String(r.name ?? "").includes(loc.name)),
    }));
  }
  if (kind === "items") {
    return (config.inventoryItems ?? []).map((item) => ({
      sku: item.sku,
      found: rows.some((r) => String(r.name ?? "").includes(item.sku) || String(r.name ?? "").includes(item.name)),
    }));
  }
  if (kind === "products") {
    return (config.fbProducts ?? []).map((p) => ({
      code: p.code,
      found: rows.some((r) => String(r.name ?? "").includes(p.code)),
    }));
  }
  if (kind === "menus") {
    return (config.fbMenus ?? []).map((m) => ({
      code: m.code,
      found: rows.some((r) => String(r.name ?? "").includes(m.code)),
    }));
  }
  if (kind === "menuProducts") {
    const menus = inventory["/api/v1/operational/fb/menus"].rows;
    const products = inventory["/api/v1/operational/fb/products"].rows;
    const links = rows;
    return (config.menuProductLinks ?? []).map((link) => {
      const menu = menus.find((m) => String(m.name ?? "").includes(link.menuCode));
      const product = products.find((p) => String(p.name ?? "").includes(link.productCode));
      const found =
        menu &&
        product &&
        links.some((l) => String(l.menu_id) === String(menu.id) && String(l.product_id) === String(product.id));
      return { menuCode: link.menuCode, productCode: link.productCode, found: Boolean(found) };
    });
  }
  if (kind === "recipeLines") {
    const products = inventory["/api/v1/operational/fb/products"].rows;
    const items = inventory["/api/v1/operational/inventory/items"].rows;
    return (config.recipes ?? []).flatMap((recipe) =>
      (recipe.lines ?? []).map((line) => {
        const product = products.find((p) => String(p.name ?? "").includes(recipe.productCode));
        const item = items.find((i) => String(i.name ?? "").includes(line.itemSku));
        const found =
          product &&
          item &&
          rows.some(
            (r) => String(r.product_id) === String(product.id) && String(r.item_id) === String(item.id),
          );
        return {
          productCode: recipe.productCode,
          itemSku: line.itemSku,
          found: Boolean(found),
          productId: product?.id,
          itemId: item?.id,
        };
      }),
    );
  }
  return [];
}

const recipeRows = inventory["/api/v1/operational/fb/recipe-lines"].rows;

const report = {
  event: "d_sams_configuration_verify",
  tenant,
  scope,
  http: Object.fromEntries(paths.map((p) => [p, inventory[p].status])),
  pilotMatch: {
    locations: matchPilot(inventory["/api/v1/operational/inventory/locations"].rows, "locations"),
    items: matchPilot(inventory["/api/v1/operational/inventory/items"].rows, "items"),
    products: matchPilot(inventory["/api/v1/operational/fb/products"].rows, "products"),
    menus: matchPilot(inventory["/api/v1/operational/fb/menus"].rows, "menus"),
    menuProducts: matchPilot(inventory["/api/v1/operational/fb/menu-products"].rows, "menuProducts"),
    recipeLines: matchPilot(recipeRows, "recipeLines"),
  },
};

console.log(JSON.stringify(report, null, 2));