# PILOT-PERM-3333 — permission reconciliation (read-only)

**Date:** 19 December 2026  
**Hosted API:** `https://bomi-gtxf.onrender.com`  
**Tenant A:** `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (Pooler Rehearsal / Hosted Assurance Tenant A)  
**Tenant B:** `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb`

**Probe:** `node scripts/hosted/hosted-permission-reconciliation-probe.mjs` (read-only GETs only; no hosted mutation).

---

## 1. Identity mapping

| JWT `sub` | User account ID | Documented persona |
|-----------|-----------------|------------------|
| `66666666-6666-4666-8666-666666666666` | `55555555-5555-4555-8555-555555555555` | **Assurance administrator** (`bootstrap_grant_administrator`; see `hosted-staging-seed.mjs`, Workstream B completion report) |
| `33333333-3333-4333-8333-333333333333` | `11111111-1111-4111-8111-111111111111` | **Staging smoke operator** (SC-NOT H5b final acceptance — explicit JWT `sub` ↔ user account mapping) |

**Tenant assignment (both):** active membership on **tenant A only** (`GET /api/v1/tenants` → single tenant id).

There is **no** hosted-staging document that defines subject `3333…` as a “limited operator” or permission-denied persona. That label appeared only in pilot closure harness copy (`BOMI-PILOT-NEXT-AGENT-MANDATE-001.md`, initial browser UAT expectation). Disposable/local tests reuse UUID `3333…` as a generic actor id; that **does not** define hosted staging intent.

---

## 2. Effective grants — staging operator (`3333…`)

**Commerce (tenant-root unless noted):**

- `commerce.storefront.write`, `commerce.catalogue.read` / `.write` / `.publish`, `commerce.delivery.write`, `commerce.media.write`, `commerce.availability.write`, `commerce.price.write`
- `commerce.order.read`, `commerce.order.manage`
- `commerce.payment.read` (tenant + **business** `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`)
- `commerce.payment.configure` (business scope)
- `commerce.notification.read`, `commerce.notification.operate` (business scope — matches durable `grant-sc-not-staging-operator.mjs` design)

**Non-commerce:**

- `workflow.submit`
- `access.manage_grants` (tenant scope in effective-permissions union)

**Storefront nav (`nav-access.ts`):** visibility requires any of `commerce.storefront.write`, `commerce.catalogue.read`, `commerce.delivery.write`, `commerce.order.read`, `commerce.notification.read`, `commerce.payment.read`. Operator holds **all six** → **Commerce → Storefront / Orders nav is expected.**

---

## 3. Authority enforcement (API)

| Check | Admin `6666…` | Operator `3333…` |
|-------|---------------|------------------|
| `GET /api/v1/auth/session` (tenant A) | 200 | 200 |
| `GET /api/v1/commerce/storefronts` (tenant A) | 200 | 200 |
| `GET /api/v1/commerce/storefronts` (tenant B) | **403** | **403** |
| `GET /api/v1/organisation/permissions?grantable=1` (tenant A) | 200 | **403** |

Cross-tenant isolation **holds** for the operator. Direct commerce routes on tenant A align with effective commerce grants (not UI-only).

Administrator `6666…` carries broad non-commerce platform grants; commerce codes are absent from the effective-permissions list but list endpoints still return 200 via administrator/bootstrap paths — consistent with prior staging behaviour.

---

## 4. WP02 — comparison to intended role

| Source | Intended role for `3333…` / `11111111…` |
|--------|----------------------------------------|
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md` | **Staging operator** for smoke storefront / notifications acceptance |
| `BOMI-PILOT-CLOSURE-PROGRAMME-OWNER-REPORT-001.md` UAT step 2 | **Storefront operator** with `commerce.storefront.write` or read bundle |
| Pilot harness (“limited operator”) | **Not a role specification** — naming error only |

**Missing owner decision:** None required for disposition of `PILOT-PERM-3333` if acceptance accepts the **documented staging storefront operator** as the persona for `3333…`.

If the owner instead wanted a **new** “commerce-denied limited operator” for hosted UAT, that persona **is not defined** in programme docs and would require a **different user account / JWT subject** and seed grants — out of scope for this read-only pass.

---

## 5. WP03 — recommendation

### **1. EXPECTED CONFIGURATION** (recommended)

Existing hosted grants and UI match the **documented staging storefront / SC-NOT operator** persona. Storefront navigation for `3333…` is **expected**. Cross-tenant API access remains **denied**.

**Action:** Close **`PILOT-PERM-3333`**; correct pilot doc wording from “limited operator” to **staging operator (`11111111…` / sub `3333…`)** where referenced.

**Note for owner awareness (not a blocker for this finding):** Operator also holds `access.manage_grants` while `GET …/permissions?grantable=1` returns 403 — nav may show Management hub; catalogue grant API is still restricted. No grant changes proposed here.

---

## 6. Disposition

| Finding | Status |
|---------|--------|
| PILOT-PERM-3333 | **CLOSED** — expected configuration; mislabel only |

**End of reconciliation.**