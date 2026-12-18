# SC-PAY INT-02 — Hosted staging activation package 001

**Workstream:** Storefront Commerce Payment — INT-01 hosted activation **preparation only**  
**Repository:** [vince13/BOMI](https://github.com/vince13/BOMI.git)  
**Approved code baseline:** `5385704a3aacad6d3c7725b4795f4d169a45bd59`  
**Status:** PACKAGE READY FOR OWNER AUTHORIZATION (no hosted execution performed)  
**Related:** [INT-01 acceptance](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-OWNER-ACCEPTANCE-REPORT-001.md), [INT-01R closure](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01R-RESIDUAL-CLOSURE-REPORT-001.md), [Migration register](../../BOMI-MIGRATION-REGISTER-001.md)

---

## 1. Executive summary and readiness recommendation

### Purpose

This package prepares a **reviewable, independently authorizable** path to apply **SC-PAY INT-01** database changes on **BOMI hosted staging** (Supabase), focusing on migrations **`0043`–`0049`**, updated **`008_payment_connections.sql`**, and **`033_commerce_payment_connections_rls.sql`**.

### Readiness recommendation

| Aspect | Assessment |
|--------|------------|
| **Repository** | INT-01 + INT-01R implemented, tested locally, published on `main` at `5385704…`. |
| **Hosted register** | Register **records** WP1 through **`0042`** on staging (17 Dec 2026). **`0043`–`0049`, `008`, `033` are NOT registered as applied.** This is an **assumption** until Approval **B** preflight confirms live schema. |
| **Activation package** | **Ready** for owner sign-off on separable approvals **A–E** (§9). |
| **Execution** | **Not authorized** by this document or by INT-01/INT-01R implementation acceptance. |

**Do not assume** hosted schema matches the repository because WP1 was applied. **Fresh preflight (Approval B)** is mandatory immediately before apply.

### Critical deltas since WP2 staging

- **`0049`:** extends `commerce_payment_provider_events.apply_result` to allow `late_success_review`.
- **`008` (replacement):** supersedes hosted definitions for `commerce_create_payment_intent`, `commerce_apply_payment_provider_event`, connection CRUD/webhook helpers, adds **`commerce_public_cod_allowed`**, late-success path for superseded intents, 24h revoked-secret grace in `commerce_payment_webhook_secret_payloads`.
- **`033`:** FORCE RLS on connection/policy/late-success tables; **deny-all** on secret table for `bomi_app`.

---

## 2. Repository baseline and commit references

Verified **18 December 2026** (local only; no hosted access).

| Check | Result |
|-------|--------|
| Branch | `main` |
| `HEAD` | `5385704a3aacad6d3c7725b4795f4d169a45bd59` |
| Sync with `origin/main` | In sync (four SC-PAY commits published) |
| Working tree | Clean except untracked `DSams Oven & Table/`, `zList` |
| Amend/reset published history | **Not performed** |

### Published INT-01 commit sequence (on `origin/main`)

| SHA | Summary |
|-----|---------|
| `ba7d77a4777d84d5778fec01755f98171c206529` | INT-01 implementation (`0043`–`0048`, `008`, `033`, app) |
| `7fb4a183c4f3bce27a138e8988b1726de0533949` | Completion report SHA |
| `a737cbcc323804f181460fffb8b4c278f7aa8ef1` | Checkout + owner acceptance evidence |
| `5385704a3aacad6d3c7725b4795f4d169a45bd59` | INT-01R residuals + `0049` + `008`/COD fixes |

---

## 3. Migration inventory and dependency graph

### Authoritative apply bundles (repository)

Source: `scripts/database/storefront-commerce-schema.mjs`

**Prerequisite on staging (already applied per register):**

- Storefront commerce `0030`–`0036`, functions `004`–`006`, policies `027`–`031`
- **SC-PAY WP1:** `0037`–`0040`, `007_storefront_payments.sql`, `032_storefront_payments_rls.sql`, `0041`, `0042`

**INT-01 package to apply (not on staging register):**

| Order | File | Transactional notes | Repeatable |
|------:|------|---------------------|------------|
| 1 | `database/migrations/0043_commerce_payment_connections.sql` | DDL + indexes; `CREATE IF NOT EXISTS` | Re-run safe for objects; avoid if tables populated |
| 2 | `database/migrations/0044_commerce_payment_connection_secrets.sql` | Secret table | Same |
| 3 | `database/migrations/0045_commerce_payment_intents_connection.sql` | Nullable `connection_id` + index | `ADD COLUMN IF NOT EXISTS` pattern |
| 4 | `database/migrations/0046_commerce_payment_policy_and_methods.sql` | `payment_method`, COD policy, `late_success_review` | Backfill `payment_method` |
| 5 | `database/migrations/0047_commerce_payment_enablements_connection.sql` | `enablements.connection_id` | Nullable FK |
| 6 | `database/migrations/0048_commerce_payment_int01_permissions.sql` | Permissions seed | Idempotent seeds expected |
| 7 | `database/migrations/0049_commerce_payment_late_success_apply_result.sql` | **DROP/ADD CHECK** on `apply_result` | Idempotent constraint replace |
| 8 | `database/functions/008_payment_connections.sql` | **CREATE OR REPLACE** functions, owners, grants | Replace definitions |
| 9 | `database/policies/033_commerce_payment_connections_rls.sql` | FORCE RLS, policies | `DROP POLICY IF EXISTS` + create |

**Not in this activation window:** WP3–WP6 storefront features, WP7 provider gates, Render/Vercel, credentials.

### Dependency graph (mermaid)

```mermaid
flowchart TD
  WP1[0037-0042 + 007 + 032]
  M43[0043 connections]
  M44[0044 secrets]
  M45[0045 intent connection_id]
  M46[0046 policy + late_success table]
  M47[0047 enablement FK]
  M48[0048 permissions]
  M49[0049 apply_result CHECK]
  F008[008_payment_connections.sql]
  P033[033 connection RLS]
  WP1 --> M43 --> M44 --> M45 --> M46 --> M47 --> M48 --> M49 --> F008 --> P033
```

### Objects affected (summary)

| Category | INT-01 impact |
|----------|----------------|
| **Tables (new)** | `commerce_business_payment_connection`, `_event`, `_secret`, `commerce_business_payment_policy`, `commerce_storefront_payment_policy`, `commerce_payment_late_success_review` |
| **Tables (altered)** | `commerce_payment_intents` (`connection_id`), `commerce_orders` (`payment_method`), `commerce_storefront_payment_provider_enablements` (`connection_id`), `commerce_payment_provider_events` (CHECK) |
| **Functions (`008`)** | `payment_connection_assert`, `commerce_create_payment_connection`, `commerce_store_payment_connection_secret`, `commerce_link_storefront_payment_connection`, `commerce_revoke_payment_connection`, `commerce_payment_webhook_resolve_intent`, `commerce_payment_webhook_secret_payloads`, `commerce_is_prepaid_payment_method`, **`commerce_public_cod_allowed`**, **`commerce_create_payment_intent`** (replace), **`commerce_apply_payment_provider_event`** (replace) |
| **Roles** | `bomi_payment_owner` (owns tables + DEFINER fns), `bomi_app`, `bomi_payment_webhook` (EXECUTE grants only) |
| **RLS `033`** | FORCE RLS on connection/event/secret/policy/late-success; **no SELECT policy on secret table** |

### Security review findings (repository-static)

| Topic | Finding |
|-------|---------|
| **`0049` / late success** | New `apply_result` value; superseded/abandoned success → **`late_success_review`** + review row; **no** order `paid` / fulfilment advance. Cancelled/completed orders: unchanged — review only. |
| **`008` apply_event** | Replaces WP1 function body; preserves idempotent `provider_event_id`, amount/currency checks, transition rules. |
| **`commerce_public_cod_allowed`** | SECURITY DEFINER, `search_path = pg_catalog`, returns **boolean only**; filtered by `storefront.id` **and** `bomi.current_tenant_id()`; EXECUTE granted to `bomi_app` only; owner `bomi_payment_owner`. |
| **Secrets** | `commerce_payment_webhook_secret_payloads` returns encrypted JSON to `bomi_app` / `bomi_payment_webhook` only via DEFINER — same WP7-transitional pattern; secret **table** remains deny-all for `bomi_app`. |
| **Legacy intents** | `connection_id` nullable; webhook verify keeps env fallback in app layer (not modified by this SQL package alone). |
| **WP1–WP6** | Additive; does not remove WP1 tables. **Replaces** two core function bodies — post-apply verify required. |

### Requires hosted inspection (cannot assume)

- Whether `0043`–`0049` were partially applied manually.
- Whether an older draft of `008` exists on staging without `commerce_public_cod_allowed` or late-success branches.
- Whether `commerce_payment_intents.connection_id` already exists with different FK/index.
- Live row counts and presence of payment intents/events (preflight snapshot §4).
- Exact Supabase project ref and `DATABASE_ADMIN_URL` target (operator confirms).
- PostgreSQL minor version and `pgcrypto`/extension set (expect PG15+ on Supabase; confirm).

---

## 4. Hosted preflight checklist (read-only)

**Companion file:** [`scripts/database/sc-pay-int01-hosted-preflight-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-preflight-readonly.sql)

| Step | Check | Pass condition | Fail action |
|------|--------|----------------|-------------|
| P1 | Database identity | `expected_supabase_project_ref` = `wadhuazwjgyvdcfceunu` and connection host/Dashboard match; `current_database()` expected | **STOP** — wrong target |
| P1b | WP2 register proxy | `wp2_0042_intent_select_policy_present` true | **STOP** — WP2/0042 not applied |
| P2 | WP1 tables exist | All `wp1_*` flags true | **STOP** — apply WP1 first (out of scope) |
| P3 | INT-01 tables absent | `int01_*` flags **false** | **STOP** if true — partial/complete apply; owner review |
| P4 | `connection_id` column | **false** before first apply | If true, inspect `0045` state |
| P5 | Roles | `bomi_app`, `bomi_payment_owner`, `bomi_payment_webhook` exist | **STOP** |
| P6 | WP2 grant | `bomi_app_has_webhook_role` true | **STOP** — run/fix WP2 |
| P7 | `apply_event` owner | `bomi_payment_owner` | **STOP** — run `0040` remediation |
| P8 | INT-01 functions absent | `cod_allowed_fn_present`, `create_connection_fn_present` **false** | **STOP** if mismatch with P3 |
| P8b | Partial drift | `suspected_partial_int01_drift` **false** before first apply | **STOP** — owner drift review |
| P9 | `apply_result` CHECK | Must **not** list `late_success_review` pre-`0049` | If present, `0049` may be applied; verify full INT-01 |
| P10 | Baseline counts | Record `intent_count`, `order_count` | Compare post-apply (§7) |

**Optional scripted preflight (future):** mirror `SC_PAY_WP1_PREFLIGHT_ONLY=1` pattern — **not implemented in repo yet**; operator may run SQL file or extend `sc-pay-wp1-verify.mjs` in a separate authorized change.

---

## 5. Backup and recovery plan

### Policy (Supabase Free / staging)

- **No PITR** on free tier. **Full database restore replaces entire staging DB**, not payment schema only.
- Unrelated staging changes after backup (notifications, geography imports, orders, SC-NOT, etc.) are **lost** on full restore.

### Backup procedure (Approval A only)

1. **Owner** confirms staging project ID (e.g. register cites `wadhuazwjgyvdcfceunu` — **reconfirm**).
2. Operator creates **full logical backup** before any INT-01 SQL:
   - Prefer: `pg_dump` custom format (`-Fc`) from a **direct** connection (`DATABASE_ADMIN_URL`), matching server major version.
   - Naming: `.local/backups/bomi-staging-pre-sc-pay-int01-YYYYMMDDTHHMMSSZ.dump` (follow prior SC-PAY backup convention).
3. Record: **file path, size, `sha256sum`, PostgreSQL version, operator, UTC timestamp**.
4. **Integrity:** `pg_restore --list` on dump file (no restore).
5. **Storage:** encrypted owner-controlled storage; access limited to recovery authority.

### Restore procedure

1. **Owner authorization** required — restores are destructive.
2. Stop Render/Vercel traffic to staging API if needed (separate Approval F).
3. Restore full database from backup per Supabase/Postgres runbook (not rehearsed in this package).
4. Re-run WP1/INT-01 verify scripts read-only; expect pre-INT-01 state.
5. Document **all data/events lost** after backup timestamp.

### Recovery authority

- **Transaction rollback:** sufficient for failed apply **within the same open transaction** before `COMMIT` (see §6).
- **Full restore:** owner + operator; not automatic.

---

## 6. Migration application runbook

**For separately authorized operator only** (`HOSTED_EXECUTION_APPROVED=1` + Approval C).

### Preconditions

- [ ] Approval A backup verified (§5).
- [ ] Approval B preflight PASS (§4).
- [ ] Repo checkout at `5385704…` (or documented successor).
- [ ] `DATABASE_ADMIN_URL` uses **session/direct** connection (not transaction pooler) for multi-statement transaction — same constraint as [`apply-sc-pay-wp1-migration.mjs`](../../../scripts/database/apply-sc-pay-wp1-migration.mjs).
- [ ] Record SHA-256 of each SQL file at apply time:

```bash
cd /path/to/BOMI
shasum -a 256 database/migrations/0043_commerce_payment_connections.sql \
  database/migrations/0044_commerce_payment_connection_secrets.sql \
  database/migrations/0045_commerce_payment_intents_connection.sql \
  database/migrations/0046_commerce_payment_policy_and_methods.sql \
  database/migrations/0047_commerce_payment_enablements_connection.sql \
  database/migrations/0048_commerce_payment_int01_permissions.sql \
  database/migrations/0049_commerce_payment_late_success_apply_result.sql \
  database/functions/008_payment_connections.sql \
  database/policies/033_commerce_payment_connections_rls.sql
```

### Apply sequence (single transaction recommended)

1. `BEGIN;`
2. Apply files **in order** from §3 table (read file contents; execute as one migration stage or per-file with verification).
3. **In-transaction smoke checks** (minimal):
   - `to_regclass('public.commerce_business_payment_connection')` not null
   - `to_regprocedure('bomi.commerce_public_cod_allowed(uuid)')` not null
   - `pg_get_constraintdef` for `late_success_review` on apply_result
4. On **any** unexpected error, ownership, grant, or policy result: `ROLLBACK;` — **STOP**, preserve logs.
5. On success: `COMMIT;`
6. Record: UTC timestamps, operator, git SHA, file checksums, backup path.

### Do not

- Re-apply if preflight shows INT-01 already present — **STOP** for drift analysis.
- Silently `DROP` hosted objects to match repo.
- Run apply without backup (Approval A).

### Automation gap

There is **no** `db:apply-sc-pay-int01` script in `package.json` yet (unlike `db:apply-sc-pay-wp1` / `db:apply-sc-pay-wp2`). Recommended follow-up under Approval C: add `apply-sc-pay-int01-staging-migrations.mjs` mirroring WP1 gate pattern. **This package documents manual/ scripted apply equivalent.**

---

## 7. Post-application verification

**Companion file:** [`scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql)

### Schema expectations

| Check | Expected |
|-------|----------|
| INT-01 tables | All `*_ok` true |
| `connection_id` | Nullable `YES` |
| `0049` | `apply_result_has_late_success` true |
| FORCE RLS | `force_rls` true on secret + connection tables |
| Secret grants | `bomi_app_secret_select_grants` = **0** |
| Function owners | `bomi_payment_owner` for listed DEFINER functions |
| `commerce_public_cod_allowed` | `app_can_exec_cod_allowed` true; `public_can_exec_secret_payloads` false |

### Security / tenant (hosted + disposable regression)

| Concern | Verification |
|---------|----------------|
| Cross-tenant connection isolation | `pnpm test:sc-pay-conn-disposable` (Approval E, local CI) |
| Secret table blocked for `bomi_app` | conn disposable + post SQL |
| COD boolean only | Code review + HTTP INT-01R tests (after deploy F) |
| Late success no auto-fulfil | INT-01R disposable R6; SQL apply_event body |

### Payment integrity (data)

- Compare pre/post **intent_count**, **order_count**, **provider_event_count** — should be **unchanged** by DDL-only apply (concurrent app activity excepted).
- `legacy_null_connection_intents` may be > 0 — expected.

### Disposable regression plan (Approval E — local/CI, not hosted DB)

Run at activation git SHA:

```bash
pnpm test:sc-pay-conn-disposable
pnpm test:sc-pay-int01r-residual-disposable
pnpm test:sc-pay-int01r-http-disposable
pnpm test:sc-pay-wp1-disposable
pnpm test:sc-pay-wp2-webhook-role-disposable
pnpm test:sc-pay-wp2-http-disposable
pnpm exec jest apps/server/src/infrastructure/payments/payment-credential-crypto.spec.ts \
  apps/server/src/modules/commerce/application/payment-int01-policy.spec.ts
```

Optional after Approval F (staging API deploy): `pnpm test:sc-pay-wp1` verify-only against hosted (`SC_PAY_WP1_VERIFY_ONLY=1`).

**No provider APIs, webhooks, or transactions.**

---

## 8. Failure and recovery matrix

| Scenario | Stop? | Rollback txn | Full restore | Evidence | Authorizer |
|----------|-------|--------------|--------------|----------|------------|
| Backup failure | **YES** | n/a | n/a | dump stderr | Owner |
| Wrong Supabase project | **YES** | n/a | n/a | preflight P1 | Owner |
| WP1 prerequisite missing | **YES** | n/a | n/a | preflight P2–P7 | Owner |
| INT-01 already partial | **YES** | n/a | Maybe | preflight P3/P8 | Owner |
| Error mid-transaction | **YES** | **ROLLBACK** | No | SQL error log | Operator |
| Ownership ≠ `bomi_payment_owner` post-apply | **YES** | If in txn ROLLBACK; else restore | Maybe | post-verify SQL | Owner |
| RLS / secret grant failure | **YES** | Same | Maybe | post-verify | Owner |
| `0049` CHECK missing | **YES** | Same | Maybe | post-verify | Owner |
| Post-apply disposable fail | **YES** | Schema may remain; **do not** auto-drop | Consider | test logs | Owner |
| Unexpected payment data change | **YES** | n/a | **Likely** | count diff | Owner |
| Apply interrupted (connection drop) | **YES** | Unknown state | **Likely** | inspect `pg_stat_activity` / preflight | Owner |

**Do not assume** forward-only repair by dropping INT-01 objects without owner-approved rollback plan.

---

## 9. Owner authorization sheet

**INT-01 / INT-01R implementation acceptance does not authorize any row below.**

| ID | Action | Scope | Risk summary | Authorized? |
|----|--------|-------|--------------|-------------|
| **A** | Staging **backup** creation | Full DB dump | Storage handling | ☐ Owner |
| **B** | Hosted **read-only preflight** | SQL §4, no writes | Credential use read-only | ☐ Owner |
| **C** | Hosted **SQL apply** INT-01 package | `0043`–`0049`, `008`, `033` | Schema replace on payment functions; irreversible without restore | ☐ Owner |
| **D** | Post-apply **read-only verification** | §7 SQL + register update | None if read-only | ☐ Owner |
| **E** | **Disposable regression** (local/CI) | pnpm scripts §7 | No hosted impact | ☐ Owner |
| **F** | **Render/Vercel** env/deploy | API + web staging | Service interruption | ☐ Owner |
| **G** | **Provider credentials** install | Paystack/Moniepoint secrets | Secret handling | ☐ Owner |
| **H** | **Paystack webhook** + sandbox | External provider | Webhook exposure | ☐ Owner |
| **I** | **WP7 Gate A–C** | Live/sandbox provider | Money movement | ☐ Owner |

Sign each row independently with date, scope text, and operator name.

---

## 10. Explicit exclusions and outstanding risks

### Exclusions (hosted activation — not authorized by this package)

- No hosted SQL apply, backup, or restoration without Approvals A–C.
- No push, Render, Vercel, credentials, webhooks, WP7, or production without separate Approvals F–I.
- `DSams Oven & Table/` and `zList` untouched.

### Outstanding risks

| Risk | Mitigation |
|------|------------|
| Hosted drift vs register | Mandatory preflight P3/P8/P9 |
| Function body replace breaks WP1 behaviour | WP1 + WP2 + conn disposable after apply (E) |
| Full restore blast radius | Document in Approval A briefing |
| No `db:apply-sc-pay-int01` automation | Manual runbook §6 or follow-up script |
| App deploy lag after SQL | COD path needs API with `commerce_public_cod_allowed` callers (Approval F) |
| Register not updated post-apply | Update `BOMI-MIGRATION-REGISTER-001.md` under Approval D |

---

## 11. Supplementary files (this package)

| File | Purpose |
|------|---------|
| `docs/implementation/storefront-commerce/BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md` | This package |
| `scripts/database/sc-pay-int01-hosted-preflight-readonly.sql` | Preflight SQL (Approval B) |
| `scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql` | Post-apply SQL (Approval D) |

---

## 12. Package commit reference

| Item | Value |
|------|--------|
| **INT-01 code baseline for apply** | `5385704a3aacad6d3c7725b4795f4d169a45bd59` |
| **Package artifacts** | This doc + SQL scripts in §11 |
| **Hosted migration executed** | **No** — requires Approvals A–C |
| **Owner authorization** | Approvals A–I in §9 are independent; INT-01 acceptance does not imply any row |

After documentation commit, record the package commit SHA in the owner activation log when Approvals A–C are granted.