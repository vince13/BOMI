# INV-OPS-01 — Verification & remediation record 001

**Programme:** INV-OPS-01  
**Verification starting commit:** `5f31cace36e607344fad58acbd6f8eb527bfe61b`  
**Mandate:** Local/disposable verification, remediation, documentation, commits to `main` (no hosted DDL, deploy, SC-PAY, SC-ORD COD, commerce stock bridge).

---

## Commands executed (representative)

| Command | Exit |
|---------|------|
| `pnpm typecheck` | 0 |
| `pnpm --filter @bomi/server build` | 0 |
| `pnpm --filter @bomi/web build` | 0 |
| `pnpm test:inv-ops-01-pilot-http` | 0 (7/7 after remediation) |
| `pnpm exec jest apps/server/test/inv-ops-01-operational-read-openapi.spec.ts apps/server/test/business-control-food-api.spec.ts --runInBand` | 0 (4/4) |
| `node scripts/database/run-core-api-isolation.mjs` | 1 (8 pass, 3 fail — see G5) |

Pilot HTTP uses **Docker only** (`scripts/database/inv-ops-01-disposable-pilot-test.mjs`, port `54355`). Hosted URLs in `.env.local` were **not** used for integration tests.

---

## Defects found and fixed (tranche 1 scope)

| ID | Finding | Fix |
|----|---------|-----|
| **V-01** | Pilot HTTP seed omitted `user_accounts` link (`supabase_user_id` → JWT `sub`); all scenarios returned **403** | Insert `user_accounts` row in `inv-ops-01-pilot-http-database.spec.ts` `seed()` |
| **V-02** | Disposable pilot script used password auth and short readiness wait; intermittent **connection terminated** on cold start | Align with `run-core-api-isolation.mjs` (`POSTGRES_HOST_AUTH_METHOD=trust`, terminate backends, post-ready sleep) |
| **V-03** | Tenant isolation test expected **200** + `[]` for unauthorised tenant; platform returns **403** | Expect **403** (consistent with `core-api-http-database.spec.ts`) |
| **V-04** | New operational GET routes not covered in automated OpenAPI check | `inv-ops-01-operational-read-openapi.spec.ts` |
| **V-05** | `test:inv-ops-01-pilot-http` pointed at raw Jest without disposable DB lifecycle | Root `package.json` → disposable script |

---

## API / tenant evidence (G2, G3)

- **Pilot HTTP (disposable DB):** Scenarios **A, B, D, E, F, G** pass — opening stock, receive + duplicate receipt block, transfer, count variance, issue/wastage, operational summary + purchase-order status.
- **Scenario C (partial receipt):** **Not tested** — schema `UNIQUE (tenant_id, order_id)` on `procurement_receipts` (documented residual).
- **Tenant:** Foreign `x-tenant-id` without membership → **403** (`The selected tenant is not authorised.`).
- **Read-only:** New routes use `AuthorisedRequestRunner` + scope checks; no write paths added on summary GETs.

---

## PWA review (G4) — static/code review

| Check | Result |
|-------|--------|
| Inventory metrics + reorder callout (`reorderThresholdSupported === false`) | OK |
| Columns show **names** (item_name, location_name), not raw UUIDs in panels | OK |
| Confirm dialogs on stock mutations (`confirmBeforeSubmit`) | OK |
| Procurement partial-receipt limitation callout + receive confirm copy | OK |
| Responsive layout | Uses shared `ContentSection` / `DataPanel` patterns (no dedicated mobile screenshot run in this verification) |

---

## Gate verdicts (mandate matrix)

| Gate | Verdict | Evidence |
|------|---------|----------|
| **G0** | **PASS** | Starting commit `5f31cac` reviewed; scope matches INV-OPS-01 tranche 1; no duplicate ledger; commerce boundary design-only |
| **G1** | **PASS** | `pnpm typecheck`, server/web **build** exit 0 |
| **G2** | **PARTIAL** | Disposable pilot proves core flows; **partial receive BLOCKED** by schema |
| **G3** | **PASS** | Foreign tenant **403**; permissions enforced on summary routes |
| **G4** | **PASS** | PWA code review; loading/empty/error via existing `DataPanel` / `apiGet` patterns |
| **G5** | **PARTIAL** | `run-core-api-isolation.mjs`: **3 failed**, **8 passed** (organisation 400, workforce/F&B 503 — not introduced by INV-OPS pilot fixes; retained as regression signal) |
| **G6** | **PASS** | `pnpm test:inv-ops-01-pilot-http` → **7/7** on disposable PostgreSQL |
| **G7** | **PASS** | This record + updated implementation record; migration proposals unchanged/unapplied |

---

## Residuals (unchanged)

- SC-ORD COD ×3, SC-PAY provider activation deferred, R9 / authority_limits, partial receipts DDL, reorder thresholds DDL, commerce stock bridge implementation, hosted pilot DDL.

---

## Exclusions confirmed

No hosted Supabase SQL/DML, Render/Vercel deploy/env changes, production activity, payment provider calls, SC-PAY activation, SC-ORD remediation, or changes under `DSams Oven & Table/` / `zList/`.