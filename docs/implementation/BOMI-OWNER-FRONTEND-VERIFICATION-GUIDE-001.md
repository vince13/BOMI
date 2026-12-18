# Owner frontend verification guide

Use a **business administrator** test identity with commerce + inventory grants on a **local or staging** stack. Do not use production.

## 1. Inventory (`/inventory`)

**Permissions:** `inventory.read` minimum; `inventory.adjust`, `inventory.move`, `inventory.count` for mutations.

1. Open **Finance & supply → Inventory**.
2. Confirm **Operational snapshot** metrics and reorder callout (“thresholds not configured”).
3. **Stock levels** show `item_name` / `location_name`, not raw ids.
4. If permitted, use **Opening stock** adjustment form; confirm dialog text.
5. **Count variances** panel shows rows or empty copy.
6. Resize to mobile width — panels stack (Playwright: `pnpm --filter @bomi/web test:e2e:inv-ops` with `PLAYWRIGHT_CHROME=chrome`).

## 2. Procurement (`/procurement`)

**Permissions:** `procurement.read`; receive/order grants for actions.

1. Open **Procurement**.
2. Confirm **Purchase order status** table with item/supplier names.
3. Confirm callout: **full order receive** only (partial not supported).
4. Receive flow: confirm dialog mentions duplicate receipt protection.

## 3. Storefront discovery

**Permissions:** any of commerce nav codes (see route audit doc).

1. Open **Commerce → Storefront**.
2. Select a storefront → **Open authenticated preview**.
3. Read **Preview and public URL** panel (tranche 1.1).
4. Optional: open `/store/<slug>` in new tab — expect either catalogue or honest “not connected” (missing template env).

## 4. Payments (inspection only)

1. `/storefront/[id]/payments` — review enablements; **do not** activate providers in this programme.
2. Status reflects API data only.

## Automated commands

| Command | Purpose |
|---------|---------|
| `pnpm typecheck` | Static |
| `pnpm test:inv-ops-01-pilot-http` | API pilot (Docker DB) |
| `node scripts/database/run-core-api-isolation.mjs` | Core regression |
| `pnpm --filter @bomi/web test:e2e:inv-ops` | PWA mock API |

**Screenshot path (when Playwright succeeds):** `docs/implementation/frontend-screenshots/inv-ops-01/`