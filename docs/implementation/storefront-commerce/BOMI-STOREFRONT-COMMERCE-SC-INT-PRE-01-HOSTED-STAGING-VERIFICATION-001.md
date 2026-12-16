# BOMI Storefront Commerce — SC-INT-PRE-01 hosted staging migration and verification 001

**Date:** 15 December 2026 (migration/security and final staging verification); reconciled 16 December 2026
**Scope:** Owner-authorised hosted staging migration 0035, hosted database security verification, SC-INT-PRE-01 hosted application deployment and controlled synthetic staging verification at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06`
**Hosted project:** BOMI hosted staging Supabase project `wadhuazwjgyvdcfceunu` (database `postgres`), hosted API `https://bomi-gtxf.onrender.com`, hosted web `https://bomi-murex.vercel.app`
**Mode:** Hosted staging only; no production, no hosted maintenance login/secret, no hosted R2 object mutation, no real order/payment/notification/customer data. Synthetic fixture/quotes created for controlled SC-INT-PRE-01 verification remain in staging.
**Status:** Migration 0035 **APPLIED AND VERIFIED** on hosted staging. SC-INT-PRE-01 application **DEPLOYED AND VERIFIED** at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06`; owner acceptance reconciled to this staging scope on 16 December 2026. This does **not** imply production readiness or full commerce activation. Defect `SC-DEF-001` (missing storefront returns HTTP 200 instead of 404) remains **separately tracked and open**.

---

## 1. Environment and connection identity

- **Hosted API:** `https://bomi-gtxf.onrender.com` (`GET /health` `200`; `GET /health/ready` `200` with `database_url: ok`, `r2_credentials: ok`, `otel_exporter: not_configured`).
- **Hosted web:** `https://bomi-murex.vercel.app` (`/store/demo` `200`; `/store/staging-smoke-mxnoso8g` `200`; missing slug renders not-found UI with HTTP 200 — `SC-DEF-001`).
- **Database connection:** existing server-side `DATABASE_ADMIN_URL`; Supavisor pooler host `aws-0-eu-west-1.pooler.supabase.com:5432`, database `postgres`, session/current role `postgres`.
- **Hosted server:** PostgreSQL `17.12` (server_version_num `170012`), UTF8, UTC; cluster `system_identifier` `7709921036448056681`.
- **Admin role facts:** `postgres` is `LOGIN NOSUPERUSER CREATEDB CREATEROLE INHERIT BYPASSRLS REPLICATION`; `bomi` schema owned by `postgres` with admin `USAGE, CREATE`; `commerce_media` owned by `postgres`; `createrole_self_grant` default empty, context `user`.
- **No hosted maintenance login or `DATABASE_URL_MAINTENANCE` was created/configured.**

### 1.1 Final deployment references

| Surface | Final reference |
| --- | --- |
| Final deployed commit | `5fee48c24429a33deccfd25f586da6aba70c3b06` on `origin/main` |
| Package commits | `86e91b7` initial accepted package (73 files); `3a08ed5` redeploy trigger; `c4c1e24` bigint `byte_size` normalisation fix; `5fee48c` tenant-prefixed public media URLs |
| Render API | `https://bomi-gtxf.onrender.com`; live/healthy; **246 OpenAPI paths** with new media routes; commit `5fee48c` behaviourally verified. Render deployment ID not independently retrievable (no Render API token; `rndr-id` is per-request ID). |
| Vercel web | Deployment `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` (`https://bomi-7w2txc13g-vincents-projects-634c172c.vercel.app`, alias `https://bomi-murex.vercel.app`) **READY** for `5fee48c`; public bundle marker scan clean. |
| Migration 0035 | Applied and verified on hosted staging 15 December 2026; **do not reapply**. |

---

## 2. Pre-migration checks and recorded baseline

- **Backup before apply:** `.local/backups/bomi-staging-2026-12-15T20-44-30-385Z.dump` (2.7 MB; local/gitignored; Supabase Free has no PITR).
- **Hosted migration ledger:** no `supabase_migrations.schema_migrations`, `supabase_migrations.migrations`, `public.schema_migrations`, or `bomi.schema_migrations` table exists. Supabase internal ledgers exist only in `auth.schema_migrations` (85), `realtime.schema_migrations` (98), `storage.migrations` (82) and do not track BOMI migrations. BOMI migration history is the repository `BOMI-MIGRATION-REGISTER-001.md` + deployed evidence; 0035 was pending there/hosted before this apply.
- **Prerequisite migrations verified present:** 37 `commerce%`/`geo_%` tables with FORCE RLS; 10 commerce permissions; storefront/media/orders/service-period/geography policies; required functions including `bomi.storefront_security_cleanup(integer,integer,integer)`, `bomi.storefront_reencrypt_credential(uuid,text,text,text,integer)`, `bomi.commerce_order_operators(uuid)`, `bomi.commerce_variant_committed_quantity(uuid)`; SC-ORD assignment column/indexes/guard; geography provenance columns/indexes and `geo_sources` table. This confirms 0030/004/027, 0031/005/028, 0032/029, 0033, 0034/030 were applied before 0035.
- **Pre-migration counts:** 1 storefront, 1 product, 1 approved external public media, 0 orders, 0 order events; geography 2 sources / 1 country / 37 states / 774 LGAs / 7,449 localities.
- **Schema/ACL baseline:** `bomi` owner `postgres`, ACL `{postgres=UC/postgres,bomi_app=U/postgres}`; admin `USAGE/CREATE` true; `bomi_app` USAGE, no CREATE.
- **Pre-existing maintenance state:** `bomi_media_maintenance_owner` absent; `bomi_media_maintenance` absent; no `storefront_media_quarantine_*` functions; no pre-existing function ACLs to reconcile for 0035.
- **Role existence checked:** `bomi_app`, `bomi_login`, `anon`, `authenticated`, `service_role`, `authenticator`, `postgres`, `supabase_admin`, `supabase_privileged_role`; no maintenance-role memberships existed.
- **Migration file reviewed:** local accepted `database/migrations/0035_storefront_media_quarantine_cleanup.sql`, SHA-256 `6d392079fc54add77f6322ceab7657ac0f5152966668d81f710f44a6c52a376e`.
- **Transactional capability:** migration was applied inside `BEGIN ... COMMIT`; migration contains only transactional PostgreSQL DDL (no `CREATE DATABASE`/non-transactional command). Exact-hosted-role model (non-superuser CREATEROLE/BYPASSRLS, default `createrole_self_grant`) locally reproduced the `ALTER FUNCTION ... OWNER` dependency on `SET ROLE` membership, and confirmed a failure inside a transaction rolled back created roles/functions with no partial privileges.
- **Hosted Supabase compatibility prerequisite:** because hosted `createrole_self_grant` was empty, the applying transaction used session-local `SET LOCAL createrole_self_grant = 'set,inherit'` (context `user`; verified writable on hosted session and rolled back in a probe) so the creating admin receives the SET/INHERIT membership required by the accepted ownership-transfer design. The migration file was **not modified**. This leaves PostgreSQL's automatic creator `ADMIN OPTION` membership plus the migration-admin self-grant `INHERIT/SET` membership rows on the maintenance roles (documented as an owner-controlled migration-admin prerequisite; no application role membership).

---

## 3. Migration 0035 application

- Applied the exact accepted migration file in one transaction via the hosted admin connection with `SET LOCAL createrole_self_grant='set,inherit'`; pre/post assertions inside the transaction; committed successfully.
- **Evidence:** `.local/evidence/sc-int-pre-01-hosted-migration-20261215.json`; migration hash above; backup path above.
- **Migration ledger:** no hosted BOMI ledger table exists; successful application recorded in `BOMI-MIGRATION-REGISTER-001.md` and this report, consistent with the established BOMI migration process.
- **Do not reapply.** Migration 0035 remains applied and verified; rerun is not required.

---

## 4. Hosted database security verification (post-commit read-only checks)

| Check | Result |
| --- | --- |
| `bomi_media_maintenance_owner` exists NOLOGIN/NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOINHERIT/BYPASSRLS | PASS |
| `bomi_media_maintenance` exists NOLOGIN/NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOINHERIT/NOBYPASSRLS | PASS |
| Both functions owned by `bomi_media_maintenance_owner`; SECURITY DEFINER; `search_path=pg_catalog` | PASS |
| Owner schema `bomi`: USAGE true, CREATE false; `public`: USAGE true, CREATE false | PASS |
| Owner table `commerce_media`: SELECT/UPDATE true; INSERT/DELETE/TRUNCATE/REFERENCES/TRIGGER false | PASS |
| Maintenance role table privileges: all false | PASS |
| Function ACL rows: exactly 4 entries across 2 functions (owner + maintenance only; EXECUTE only; no PUBLIC) | PASS |
| `bomi_media_maintenance` execute both functions | PASS |
| `bomi_app`, `bomi_login`, `anon`, `authenticated`, `service_role`, PUBLIC execute both functions | DENIED (PASS) |
| Application roles membership in maintenance/owner roles | none (PASS) |
| Maintenance caller membership in owner role / owner in maintenance role | none (PASS) |
| Expected admin memberships | `postgres` has creator `ADMIN OPTION` and self-grant `INHERIT/SET` rows on both maintenance roles only (migration-admin prerequisite; no login/app role) |
| No unexpected direct function grants/ACLs | PASS (only owner + maintenance grantees) |

### 4.1 Safe functional checks (no new credentials; rolled-back transactions)

- Using the hosted admin connection inside transaction-local `SET LOCAL ROLE bomi_media_maintenance` (no maintenance login created), `storefront_media_quarantine_candidates(24)` executed successfully and returned **0** candidate rows.
- Retention bound validation: `candidates(0)`, `candidates(721)`, `candidates(NULL)`, `expire(<uuid>,0)`, `expire(<uuid>,721)`, and `expire(<uuid>,NULL)` all raised expected `23514` validation errors; each test transaction was rolled back.
- `storefront_media_quarantine_expire(<non-existent uuid>,24)` returned `false`; no hosted record was changed.
- Existing hosted media: 1 synthetic record (`external` bucket, `approved`, public); defined function predicates require `status='pending' AND bucket <> 'external' AND created_at < cutoff`; query count of eligible pending managed media older than 24h = **0**. No hosted `commerce_media` row was expired, inserted, or deleted.
- No hosted fixture rows were created or deleted during migration verification; no cleanup was run.

### 4.2 Final hosted security regression (7/7 PASS)

Re-verified after application deployment: maintenance roles/function ownership/ACL/schema/retention intact; `bomi_media_maintenance` caller cannot directly read `commerce_media`; retention bounds `1..720` reject `0/721/NULL`; hosted API authentication and tenant isolation enforced (`401` unauthenticated; own tenant `200`; cross-tenant `403 tenant_not_authorised`). Evidence: `.local/evidence/sc-int-pre-01-hosted-security-regression-20261215.json`.

---

## 5. Hosted staging integration tests

### 5.1 Historical pre-deployment baseline (15 December 2026 — preserved for audit history)

Before the SC-INT-PRE-01 application package was committed/pushed/deployed, the hosted staging application still ran the prior release. Tests against that prior deployment recorded expected pre-fix blockers: public-bucket upload intent instead of private quarantine, missing preview/reject/withdraw/cleanup routes, collection capability over-promise, and mobile header overflow at 390 px. Hosted mutations were avoided at that stage (quotes `0→0`, orders `0→0`, media `1→1`); no R2 objects were uploaded/copied/deleted/listed. These historical pre-deployment findings were **resolved by deployment of the accepted SC-INT-PRE-01 package and fixes (`5fee48c`, with `c4c1e24`)** and are superseded for application behaviour by §5.2. Hosted migration 0035/security evidence in §§2–4 remains valid and unchanged.

### 5.2 Final deployed verification at commit `5fee48c24429a33deccfd25f586da6aba70c3b06`

Final deployment references are in §1.1. Two application defects found during staged verification were corrected before final acceptance: `c4c1e24` normalised PostgreSQL `bigint` `byte_size` strings; `5fee48c` added tenant prefix to public media URLs across preview/catalogue/workspace/remediation.

| Area | Final result / evidence |
| --- | --- |
| Hosted media lifecycle | **13/13 PASS** (`.local/evidence/sc-int-pre-01-hosted-media-lifecycle-20261215.json`): upload-intent targets private quarantine (`bomi-evidence-staging`, tenant `commerce-quarantine/` prefix, `approvalRequired: true`); caller-supplied approval status rejected with no row; new record pending; unauthorized preview/approve denied (`401`/`404`); authorized preview returns signed quarantine image; approval copies to public bucket and public URL serves matching bytes; withdraw removes public object and marks `withdrawn`; pending absent from public; reject removes quarantine object; cleanup endpoint non-destructive; audit events match media lifecycle actions. |
| Hosted delivery availability | **7/7 PASS** (`.local/evidence/sc-int-pre-01-hosted-delivery-20261215.json`; fixture evidence `sc-int-pre-01-delivery-fixture-20261215.json`): owner-approved synthetic fixture applied at `2026-12-15T22:34:46.661Z` with 1 locality coverage area (Ebonyi/Abakaliki/Achara Nkaleke) and 7 active daily 09:00–17:00 slots (cutoff 15, capacity 5); collection capability remained false with 0 points; positive delivery quote `201` with subtotal `500000` + delivery fee `50000` = total `550000`; out-of-coverage `409 delivery_unavailable`; invalid slot `409 slot_unavailable`; collection capability-disabled `409 collection_unavailable`; rejected attempts created no extra quotes/orders; orders remained `0`. Positive collection with active point, delivery-disabled negative scenario and hosted timeout/503 injection were **not** hosted-tested. |
| Hosted browser/responsive/reliability | **17/17 PASS** at 390/768/1280 px (`.local/evidence/sc-int-pre-01-hosted-browser-20261215.json`): storefront renders catalogue/product details/prices; no horizontal overflow at 390/768/1280 (`scrollWidth === innerWidth`); mobile menu opens/closes; header/menu/bag controls usable; product detail usable; add-to-bag/checkout usable with delivery coverage/slots shown and collection disabled/hidden; demo preview makes no live API calls; genuine missing-slug UI rendered. **Missing slug returned HTTP `200`** with not-found UI — known root streaming-boundary defect, tracked separately as `SC-DEF-001`. |
| Hosted security regression | **7/7 PASS** (see §4.2). |
| Local final regression | Full Jest **77 passed suites, 12 skipped; 344 passed tests, 53 skipped; 397 total**; disposable **110/110** script checks plus embedded Jest **4 suites / 25 tests**; local Playwright resilience **9/9**, demo **4/4**, workspace docs **2/2**; `pnpm typecheck`, `pnpm build`, ESLint, Prettier and `git diff --check` passed. |

Final hosted data counts (`.local/evidence/sc-int-pre-01-hosted-final-counts-20261215.json`, captured `2026-12-15T23:20:47.432Z`): media `1 → 13` (1 existing approved external + 12 withdrawn synthetic), audit events `485 → 515`, quotes `0 → 2` open synthetic, quote lines `2`, orders `0`, order events `0`, fixture coverage areas `0 → 1`, active slots `0 → 7`, collection points `0`, product-media links `1`, credentials `1`, tenants `4` unchanged.

### 5.3 Synthetic records left in hosted staging

The synthetic delivery coverage/slots fixture and 2 open synthetic quotes remain in hosted staging, along with the withdrawn synthetic media records from the controlled media lifecycle tests. These records are retained as staging evidence; **do not remove synthetic records, alter hosted fixtures, create maintenance credentials or make additional hosted mutations without separate authorization**.

---

## 6. Blockers, deviations and residual limitations

### 6.1 Historical blockers superseded by deployment

The pre-deployment blockers recorded at the initial staging stage (public-bucket upload intent, missing preview/reject/withdraw/cleanup routes, collection over-promise, mobile overflow, and pending application deployment) were resolved by commits `86e91b7`→`5fee48c` and verified in §5.2. Historical pre-deployment evidence is preserved in §5.1 and is not erased.

### 6.2 Outstanding limitations and separately tracked defect (not waived)

1. **`SC-DEF-001` — missing storefront HTTP 200 instead of 404:** root `apps/web/src/app/loading.tsx` commits a streaming 200 before route-level `notFound()`; genuine “Storefront not found.” UI renders. Separately tracked in `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`; does not reopen SC-INT-PRE-01; must be resolved with strict 404/200 tests before any production-ready declaration.
2. **Positive collection checkout with active collection point not hosted-tested:** collection capability false and 0 points; only negative `409 collection_unavailable` hosted-verified.
3. **Delivery-disabled negative scenario not hosted-tested:** hosted storefront delivery capability remained enabled.
4. **Hosted timeout/503 fault injection not performed:** local mock resilience (9/9) only.
5. **Maintenance login / `DATABASE_URL_MAINTENANCE` not created/configured:** scheduled cross-tenant cleanup remains inactive; login creation, secret custody and Supabase pooler compatibility require separate owner approval/verification.
6. **Hosted admin compatibility:** migration 0035 required session-local `createrole_self_grant='set,inherit'`; resulting migration-admin `ADMIN OPTION` + `INHERIT/SET` memberships on both maintenance roles remain owner-controlled. No hosted BOMI migration ledger table exists; repository register + evidence remain authoritative.
7. **No hosted R2 remediation/inventory:** broad R2 inventory, legacy-media remediation, copy/delete/list of hosted R2 objects were not executed or authorised; remediation/orphan-inventory tooling is accepted local implementation only.
8. **Render deployment ID not independently retrieved:** no Render API token; `rndr-id` is a per-request ID. Deployed commit `5fee48c` verified behaviourally.
9. **Synthetic staging records remain:** fixture (1 coverage area + 7 active slots), 2 open synthetic quotes, 2 quote lines, 12 withdrawn synthetic media, audit total 515; retain without separate authorisation.
10. **No full hosted order/payment journey or production claim:** orders `0`, order events `0`; no hosted order placement, payments, notifications, receipts, registered customer accounts, production launch or D Sams changes. Subscription/notifications/payments remain separately gated.

---

## 7. Git and deployment state at reconciliation

- Branch `main`, HEAD `5fee48c24429a33deccfd25f586da6aba70c3b06`; package commits pushed to `origin/main`.
- Final Render (`bomi-gtxf.onrender.com`) and Vercel (`dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy`, alias `bomi-murex.vercel.app`) deployments verified for `5fee48c`.
- Acceptance reconciliation, defect tracking and SC-NOT planning are documentation-only working-tree changes; no commit/push, deployment, hosted SQL/data mutation, credential/env change, provider activation or D Sams modification was performed during reconciliation. Pre-existing untracked `DSams Oven & Table/` (clean at `ef0f3a5`) and `zList` remain untouched.

---

## 8. Recommended next task

1. Resolve separately tracked defect `SC-DEF-001` locally (strict HTTP 404 for missing storefront, 200 for existing storefront, intact UX/loading/error states, updated integration/E2E tests) under separate authorization; no unrelated routing changes.
2. If hosted verification of remaining SC-INT scenarios is desired, obtain separate owner authorization for controlled fixture/test additions covering positive collection with active collection point, delivery-disabled negative scenario, and timeout/503 fault injection (without altering retained synthetic fixtures destructively).
3. Owner decisions for maintenance login/`DATABASE_URL_MAINTENANCE`, pooler compatibility, migration-admin membership cleanup, and approved R2 legacy-media/orphan remediation.
4. Review the SC-NOT architecture and implementation proposal (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`) and record required owner decisions before any SC-NOT implementation, migrations, provider activation or secrets.
