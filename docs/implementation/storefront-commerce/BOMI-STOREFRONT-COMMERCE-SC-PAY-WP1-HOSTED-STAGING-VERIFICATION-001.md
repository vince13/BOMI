# BOMI Storefront Commerce — SC-PAY WP1 hosted staging verification 001

**Status:** **H5 WP1 APPLIED — HOSTED STAGING VERIFIED**; **0040 ownership remediation — PENDING HOSTED EXECUTION**; **verifier defect — CORRECTED LOCALLY (pending commit/deploy)**  
**Recorded:** 2026-12-17 (WAT execution window); ownership/verifier remediation recorded 2026-12-17 (local)  
**Repository baseline (H5 apply):** `4bfa21efb1f7f34874b355185a5c1cac00dcbdeb`  
**Authority:** Owner authorization — SC-PAY WP1 hosted staging migration (bounded); ownership remediation is a separate forward migration (`0040`) — **not executed on hosted staging**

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

### 5.2 Function ownership — pending hosted execution (`0040`)

On hosted at H5 apply, four helpers are owned by **`postgres`** (migration creator), not **`bomi_payment_owner`**:

| Function | Security | Created in | Intended owner | EXECUTE (effective) |
|----------|----------|------------|----------------|---------------------|
| `commerce_payment_registry_capability_includes` | **INVOKER** (SQL `IMMUTABLE`) | `0039` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner` (no webhook) |
| `commerce_payment_checkout_provider_eligible` | **DEFINER** | `0039` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner` |
| `commerce_list_checkout_payment_providers` | **DEFINER** | `0039` | `bomi_payment_owner` | `bomi_app` only (tenant context; not webhook) |
| `commerce_payment_provider_is_active` | **DEFINER** | `0038` | `bomi_payment_owner` | `bomi_app`, `bomi_payment_owner`, `bomi_payment_webhook` |

Core mutators from `007` (`commerce_create_payment_intent`, `commerce_configure_storefront_payment`, `commerce_apply_payment_provider_event`, etc.) are already owned by **`bomi_payment_owner`**.

**Local remediation (not applied hosted):** `database/migrations/0040_storefront_payment_function_ownership.sql` — prerequisite guards, `ALTER FUNCTION … OWNER TO bomi_payment_owner`, idempotent `REVOKE ALL FROM PUBLIC` + least-privilege `GRANT EXECUTE`. Apply helper: `HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-sc-pay-wp1-ownership-remediation.mjs` (owner authorization required). Rollback notes: `database/migrations/rollback/0040_storefront_payment_function_ownership_rollback.sql` (restore from §2 backup if revert needed).

**Safety rationale:** Changing owner does not alter function bodies, `SECURITY` mode, or RLS. DEFINER helpers run as `bomi_payment_owner` once owned correctly (matching `007`). The capability helper remains INVOKER; ownership aligns with the payment ownership role without widening grants.

### 5.3 Verifier defect — corrected locally (pending deployment)

At H5, `sc-pay-wp1-verify.mjs` set `*_owner: false` but reported **ok:true** because `fail()` only appended to `failures` when a detail string was truthy.

**Local fix:** `recordVerificationCheck()` always records failures; owner lookup uses `to_regprocedure`; checks include `commerce_payment_registry_capability_includes` and expected `SECURITY DEFINER` flags. Disposable proof: `pnpm test:sc-pay-wp1-verify`, `pnpm test:sc-pay-wp1-ownership-disposable`, `pnpm test:sc-pay-wp1-verify-disposable`.

After **0040** is applied on hosted, re-run `pnpm db:verify-sc-pay-wp1` with the corrected verifier (post-commit) to close ownership verification.

### 5.4 Other follow-ups

1. **No storefront payment configuration** on staging yet (0 settings / enablements) — expected until operator configure grants + WP2 HTTP.
2. **No payment HTTP/checkout** — WP1 schema only; OpenAPI still finance-only payment paths.
3. **Supabase Free** — no PITR; rely on manual dumps (§2).

---

## 6. Exclusions confirmed

No WP2, provider credentials, sandbox/live payments, Render/Vercel changes, production DB, `0035` reapply, or changes to `DSams Oven & Table/` / `zList`.