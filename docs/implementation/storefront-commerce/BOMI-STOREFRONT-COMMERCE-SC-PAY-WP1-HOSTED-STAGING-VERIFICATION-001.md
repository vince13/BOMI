# BOMI Storefront Commerce — SC-PAY WP1 hosted staging verification 001

**Status:** **H5 WP1 + `0040` OWNERSHIP — APPLIED AND VERIFIED ON HOSTED STAGING**  
**Recorded:** 2026-12-17 (WAT); H5 apply 17 Dec; `0040` ownership apply 17 Dec 00:31 WAT window  
**Repository baseline:** H5 `4bfa21e`; `0040` apply at `4f40015bcb5ba2a54b09039fc1a3598780f4ae3e`  
**Authority:** Owner authorization — SC-PAY WP1 hosted staging (H5) and separate owner authorization — migration `0040` on existing BOMI staging only (17 Dec 2026)

---

## 1. Pre-execution

| Check | Result |
|-------|--------|
| `main` / `origin/main` | `4bfa21e` synchronized |
| `DATABASE_ADMIN_URL` connection | `aws-0-eu-west-1.pooler.supabase.com:**5432**` — session-suitable (not transaction pooler **6543**) |
| Pre-SC-PAY state | `pnpm db:preflight-sc-pay-wp1` **ok:true** — commerce foundation present, SC-PAY absent |
| Baseline counts (preflight) | orders **8**, storefronts **1** |
| Baseline regression | `pnpm test:hosted-storefront-focused-regression` **21/21 PASS** (2026-12-16T23:02:28Z) |
| Backup disk | ~69 GiB available on staging backup volume |

---

## 2. Backup evidence

| Item | Value |
|------|--------|
| Command | `BACKUP_LABEL=pre-sc-pay-wp1-20261217 node scripts/database/hosted-free-backup.mjs` |
| File | `.local/backups/bomi-staging-pre-sc-pay-wp1-20261217.dump` (gitignored) |
| Size | **3,041,644** bytes |
| Archive timestamp | 2026-12-17 00:02:58 WAT |
| `pg_restore -l` | **3,418** TOC entries; format CUSTOM; dumped from **PostgreSQL 17.12** |
| Recovery note | Full restore reverts **entire** staging DB including SC-NOT and geography — same constraint as prior storefront migrations |

---

## 3. Migration application

| Item | Value |
|------|--------|
| Command | `HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-sc-pay-wp1-migration.mjs` |
| Transaction | **committed** (single `BEGIN`…`COMMIT` with in-transaction verify) |
| Stages | `0037` → `0038` → `0039` → `007` → `032` |
| Baseline data | orders **8**, storefronts **1** unchanged (`baseline_data_unchanged: true`) |

---

## 4. Postflight verification

| Command | Result |
|---------|--------|
| `pnpm db:verify-sc-pay-wp1` (at H5 apply baseline `4bfa21e`) | **ok:true** with **false owner flags** on four helpers — see §5 (verifier did not fail the run) |
| Hosted PostgreSQL | **17.12** |

### Commerce / payment counts (after)

| Object | Count |
|--------|------:|
| `commerce_orders` | 8 (all `payment_status = not_required`) |
| `commerce_storefronts` | 1 |
| `commerce_notifications` | 8 |
| `commerce_payment_intents` | 0 |
| `commerce_storefront_payment_settings` | 0 |
| `commerce_storefront_payment_provider_enablements` | 0 |
| Registry providers | mock, moniepoint, paystack (active); flutterwave (inactive) |

### SC-INT / SC-NOT preservation (read-only)

| Check | Result |
|-------|--------|
| `bomi.storefront_media_quarantine_candidates(integer)` | present |
| SC-NOT policies on notification tables | **6** |
| `commerce_notification_settings` rows | unchanged presence (count verified post-apply) |

### Post-migration regression

`pnpm test:hosted-storefront-focused-regression` — **21/21 PASS** (2026-12-16T23:05:35Z)

---

## 5. Residual risks and follow-ups

### 5.1 H5 migration (applied and verified)

- Stages **0037 → 0038 → 0039 → 007 → 032** committed on hosted staging; baseline orders **8** unchanged; post-apply regression **21/21 PASS**.
- Backup evidence preserved in §2 (`.local/backups/bomi-staging-pre-sc-pay-wp1-20261217.dump`).

### 5.2 Function ownership — historical gap at H5 (closed by §7)

At H5 apply, four helpers were owned by **`postgres`** (migration creator), not **`bomi_payment_owner`**:

| Function | Security | Created in | Intended owner | EXECUTE (effective) |
|----------|----------|------------|----------------|---------------------|
| `commerce_payment_registry_capability_includes` | **INVOKER** (SQL `IMMUTABLE`) | `0039` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner` (no webhook) |
| `commerce_payment_checkout_provider_eligible` | **DEFINER** | `0039` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner` |
| `commerce_list_checkout_payment_providers` | **DEFINER** | `0039` | `bomi_payment_owner` | `bomi_app` only (tenant context; not webhook) |
| `commerce_payment_provider_is_active` | **DEFINER** | `0038` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner`, `bomi_payment_webhook` |

Core mutators from `007` (`commerce_create_payment_intent`, `commerce_configure_storefront_payment`, `commerce_apply_payment_provider_event`, etc.) are already owned by **`bomi_payment_owner`**.

**Remediation:** Applied on hosted staging — see **§7**. Rollback notes: `database/migrations/rollback/0040_storefront_payment_function_ownership_rollback.sql` (prefer §7.1 or §2 backup; no automatic owner revert).

### 5.3 Verifier defect — corrected (`4f40015`) and used for `0040` gate

At H5, `sc-pay-wp1-verify.mjs` set `*_owner: false` but reported **ok:true** because `fail()` only appended to `failures` when a detail string was truthy. Fixed in `4f40015` (`recordVerificationCheck`, `to_regprocedure` owner checks). Pre-`0040` hosted verify correctly returned **ok:false** with four owner failures; post-`0040` **ok:true** (§7.3).

### 5.4 Other follow-ups

1. **No storefront payment configuration** on staging yet (0 settings / enablements) — expected until operator configure grants + WP2 HTTP.
2. **No payment HTTP/checkout** — WP1 schema only; OpenAPI still finance-only payment paths.
3. **Supabase Free** — no PITR; rely on manual dumps (§2).

---

## 6. Exclusions confirmed

No WP2, provider credentials, sandbox/live payments, Render/Vercel changes, production DB, `0035` reapply, or changes to `DSams Oven & Table/` / `zList`.

---

## 7. Migration `0040` — ownership remediation (hosted staging)

### 7.1 Pre-execution and backup

| Check | Result |
|-------|--------|
| `main` / `origin/main` | **`4f40015`** synchronized |
| `0040` migration + apply helper | present at `4f40015` |
| `DATABASE_ADMIN_URL` | `aws-0-eu-west-1.pooler.supabase.com:**5432**` (session-suitable) |
| Pre-apply `pnpm db:verify-sc-pay-wp1` | **ok:false** — four `*_owner: got=postgres` failures only (all other checks true) |
| `0040` already applied | **no** (`list` function owner **postgres**) |
| SC-INT / SC-NOT / SC-ORD | `storefront_media_quarantine_candidates` present; **6** SC-NOT policies; `commerce_order_operators(uuid)` present |
| Backup disk | ~69 GiB available |

| Item | Value |
|------|--------|
| Command | `BACKUP_LABEL=pre-sc-pay-wp1-0040-20261217 node scripts/database/hosted-free-backup.mjs` |
| File | `.local/backups/bomi-staging-pre-sc-pay-wp1-0040-20261217.dump` (gitignored) |
| Size | **3,112,126** bytes |
| Archive timestamp | 2026-12-17 00:31 WAT (local write) |
| `pg_restore -l` | **3,483** TOC entries; PostgreSQL custom format |
| Prior recovery point | `.local/backups/bomi-staging-pre-sc-pay-wp1-20261217.dump` (§2) |

### 7.2 Apply transaction

| Item | Value |
|------|--------|
| Command | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-sc-pay-wp1-ownership` |
| SQL | `0040_storefront_payment_function_ownership.sql` only (no 0037–0039/007/032 reapply) |
| Outcome | **committed** — in-transaction `verifyScPayWp1` **ok:true** before commit |

### 7.3 Postflight verification (`pnpm db:verify-sc-pay-wp1`)

| Check | Result |
|-------|--------|
| Overall | **ok:true**, `failures: []` |
| Four helper owners | all **`bomi_payment_owner`** |
| Security modes | three **DEFINER** (`list`, `eligible`, `is_active`); `registry_capability_includes` **INVOKER** (`security_definer: false`) |
| PUBLIC `EXECUTE` | **false** on all four |
| `bomi_app` `EXECUTE` | **true** on all four |
| `bomi_payment_webhook` | **true** only on `commerce_payment_provider_is_active`; **false** on list/eligible/capability |
| RLS / FORCE | payment tables **ok** (`tables_rls_force`) |
| Order payment-status guard | **present** (`order_payment_status_guard_trigger`) |
| Registry | **3** active providers; moniepoint non-redirect / paymentMethods checks **ok** |

### 7.4 Data and adjacent workstreams (unchanged)

| Object | Count |
|--------|------:|
| `commerce_orders` | **8** (0 non-`not_required` payment_status) |
| Payment settings / enablements | **0** / **0** |
| Payment intents / provider events | **0** / **0** |

### 7.5 Focused regression

`pnpm test:hosted-storefront-focused-regression` — **21/21 PASS** (`recordedAt` 2026-12-16T23:31:56Z, `gitHead` `4f40015`).

**Skipped scenarios (safe by design, not failures):** `public_api_catalogue`, `public_api_delivery`, `public_api_product_media`, `public_api_geography` — `STOREFRONT_TEMPLATE_*` signing credentials not in local env (suite marks skipped, overall **ok:true**).

**Confirmed:** non-destructive (no order creation, no payment HTTP, mock-only notification providers per Render env snapshot); no real payments, webhooks, or external messages.

---

## 8. Outstanding risks (post-`0040`)

1. No storefront payment configuration on staging (0 settings / enablements) — WP2 / operator configure still required.
2. No payment HTTP/checkout on staging API surface (finance-only paths).
3. Supabase Free — no PITR; rely on manual dumps (§2, §7.1).
4. WP2 and provider activation remain separately gated.