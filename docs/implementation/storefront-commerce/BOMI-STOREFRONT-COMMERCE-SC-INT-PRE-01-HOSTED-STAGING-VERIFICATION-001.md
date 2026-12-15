# BOMI Storefront Commerce — SC-INT-PRE-01 hosted staging migration and verification 001

**Date:** 15 December 2026
**Scope:** Owner-authorised hosted staging migration 0035, hosted database security verification, and non-destructive hosted staging integration tests
**Hosted project:** BOMI hosted staging Supabase project `wadhuazwjgyvdcfceunu` (database `postgres`), hosted API `https://bomi-gtxf.onrender.com`, hosted web `https://bomi-murex.vercel.app`
**Mode:** Hosted staging only; no production, no commit/push/merge/deployment, no hosted maintenance login/secret, no hosted R2 object mutation, no real order/payment/notification/customer data
**Status:** Migration 0035 **APPLIED AND VERIFIED** on hosted staging. Hosted application code remains the prior deployment (SC-INT-PRE-01 local application code was not deployed under this mandate), so application-behaviour staging tests show expected pre-fix failures/blockers listed in §6. Local acceptance remains as recorded separately.

---

## 1. Environment and connection identity

- **Hosted API:** `https://bomi-gtxf.onrender.com` (`GET /health` `200`; `GET /health/ready` `200` with `database_url: ok`, `r2_credentials: ok`, `otel_exporter: not_configured`).
- **Hosted web:** `https://bomi-murex.vercel.app` (`/store/demo` `200`; `/store/staging-smoke-mxnoso8g` `200`).
- **Database connection:** existing server-side `DATABASE_ADMIN_URL`; Supavisor pooler host `aws-0-eu-west-1.pooler.supabase.com:5432`, database `postgres`, session/current role `postgres`.
- **Hosted server:** PostgreSQL `17.12` (server_version_num `170012`), UTF8, UTC; cluster `system_identifier` `7709921036448056681`.
- **Admin role facts:** `postgres` is `LOGIN NOSUPERUSER CREATEDB CREATEROLE INHERIT BYPASSRLS REPLICATION`; `bomi` schema owned by `postgres` with admin `USAGE, CREATE`; `commerce_media` owned by `postgres`; `createrole_self_grant` default empty, context `user`.
- **No hosted maintenance login or `DATABASE_URL_MAINTENANCE` was created/configured.**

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

## 3. Migration 0035 application

- Applied the exact accepted migration file in one transaction via the hosted admin connection with `SET LOCAL createrole_self_grant='set,inherit'`; pre/post assertions inside the transaction; committed successfully.
- **Evidence:** `.local/evidence/sc-int-pre-01-hosted-migration-20261215.json`; migration hash above; backup path above.
- **Migration ledger:** no hosted BOMI ledger table exists; successful application recorded in `BOMI-MIGRATION-REGISTER-001.md` and this report, consistent with the established BOMI migration process.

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
- No hosted fixture rows were created or deleted; no cleanup was run.

## 5. Hosted staging integration tests (non-destructive, existing synthetic storefront)

Synthetic staging fixture used read-only/existing state: tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, storefront `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` (`staging-smoke-mxnoso8g`), product `97d17989-8f09-4836-95c1-b2f2c08a9735`, variant `03cf77c1-640d-4487-8ca5-47b3c52b411c`, zone `4d0eff71-b3c4-4422-9962-599db2555831`; delivery capability true, collection capability false; coverage areas 0, slots 0, collection points 0; 1 approved external media; 0 quotes/orders.

| Area | Result / evidence |
| --- | --- |
| Public storefront rendering | PASS: `/store/staging-smoke-mxnoso8g` `200`; title `BOMI Staging Smoke Storefront — Staging verification`, product `Staging Smoke Dish` present, approved external image URL present; `/store/demo` `200` sample; mobile 390/desktop 1280 menu/bag present |
| Public resilience/not-found | Healthy `200` PASS; missing slug `/store/sc-int-pre-01-missing-slug` returns `200` with genuine `Storefront not found` UI (known root streaming-boundary limitation; strict 404 remains separate); hosted timeout/503 injection not performed (no failure-injection authorisation); local mock resilience 9/9 accepted |
| Product catalogue/media visibility | PASS: operator `GET /api/v1/commerce/media` `200` shows 1 approved public external media; `GET /api/v1/commerce/products` `200` shows 1 active product; public HTML shows approved product/image; pending/private hiding not exercised hosted because no pending/private fixture exists (fixture creation requires separate approval; local disposable verified) |
| Media upload quarantine / pending | **FAIL on hosted deployed code:** operator `POST /api/v1/commerce/media/upload-intent` `200` returned metadata bucket `bomi-public-bucket`, object key `<tenant>/commerce/<uuid>.jpg` (direct public bucket) instead of private quarantine/pending flow. No object was uploaded, no R2/DB mutation. SC-INT-PRE-01 local code fixes this but is not deployed (deployment excluded from mandate) |
| Authorized preview/approval | **NOT DEPLOYED / NOT EXECUTED:** hosted OpenAPI 242 paths exposes old `media/{id}/approve` but `preview`, `reject`, `withdraw`, `cleanup-quarantine` return `404`; public media quarantine storage config not verified; no hosted media mutation performed |
| Delivery availability/coverage | Existing config has delivery capability true but 0 coverage areas/0 slots; backend quote out-of-coverage delivery returned `409 delivery_unavailable` PASS; successful delivery quote not tested (needs hosted fixture creation approval) |
| Collection-point availability | Existing config has collection capability false and 0 points, but hosted UI renders `Collection available` (**FAIL** — known SC-INT-PRE-01 UI fix not deployed); backend quote collection returned `409 collection_unavailable` PASS; capability-disabled-with-point behavior not hosted-tested (needs fixture/point creation approval) |
| Mobile rendering/layout | **FAIL on hosted deployed code:** at 390×844 `scrollWidth=462` vs `innerWidth=390` horizontal overflow; menu/bag present. Desktop 1280 no overflow PASS. Local SC-INT-PRE-01 mobile header fix is in uncommitted working tree, not deployed |
| Backend rejection unavailable fulfilment | PASS for current unconfigured availability: delivery `409 delivery_unavailable`, collection `409 collection_unavailable`; DB quotes/orders remained 0 before/after; no hosted order/quote created |

All hosted mutations avoided: before/after checks confirmed quotes `0→0`, orders `0→0`, media `1→1`; no R2 objects uploaded/copied/deleted/listed; no hosted fixtures inserted/deleted; no payment/notification/real customer activity.

## 6. Blockers, deviations and residual risks

1. **Application code not deployed:** SC-INT-PRE-01 local code remains uncommitted/unpushed/undeployed per mandate. Hosted staging therefore still exposes old behavior: public-bucket upload intent (no quarantine/pending), absent preview/reject/withdraw/cleanup routes, collection capability overpromise, and mobile header overflow. These are deployment-boundary blockers, not new local code defects; local package tests pass. Deployment requires separate owner approval.
2. **Hosted admin compatibility:** applying 0035 required session-local `createrole_self_grant='set,inherit'` because hosted `postgres` is non-superuser with empty default self-grant. The migration file was not modified; resulting migration-admin `ADMIN OPTION` + `INHERIT/SET` memberships on both maintenance roles remain (expected prerequisite for ownership transfer/idempotent rerun, must remain owner-controlled). If owner wants migration admin membership removed after rerun capability is no longer needed, that requires separate owner decision/cleanup.
3. **No hosted migration ledger table:** application migration recording remains repository register + verification evidence; if an external Supabase migration ledger is expected, owner must define/approve it separately.
4. **Maintenance login / `DATABASE_URL_MAINTENANCE` not created/configured:** scheduled cross-tenant cleanup remains inactive; login creation, secret custody, and Supabase pooler compatibility for the future maintenance login require separate owner approval/verification.
5. **Hosted fixture/API configuration gaps:** delivery coverage/slots/collection point fixture not applied (requires separate approval); public media quarantine/public bucket config and authorized preview/approval hosted flow remain unverified; strict HTTP 404 streaming-boundary and timeout/503 hosted fault injection remain separate tasks.
6. **No hosted R2 remediation/inventory:** not executed or authorised; no hosted R2 access performed.
7. **No production claim:** production launch, payments, notifications, real customer orders and D Sams changes remain outside scope.

## 7. Git and deployment state

- Branch `main`, HEAD `f1618a0` (`Harden public storefront failure states and timeout budget`); local SC-INT-PRE-01 application/migration/test/docs changes and acceptance/hosted evidence remain uncommitted working-tree changes.
- No commit, push, merge, branch change, deployment, production change, secret/env change, maintenance credential, or D Sams modification. `DSams Oven & Table/` remains clean at `ef0f3a5`; `zList` untouched.

## 8. Recommended next task

Obtain owner approval to commit/push and deploy the accepted SC-INT-PRE-01 application package to staging (Render API + Vercel web), then rerun hosted staging tests for quarantine upload/pending, authorized preview/approve/reject/withdraw, capability-driven delivery/collection and mobile header layout. Separately decide/approve hosted synthetic delivery fixture SQL, public media quarantine bucket configuration, and maintenance-login/`DATABASE_URL_MAINTENANCE` setup (including pooler compatibility). No hosted readiness is claimed until those steps are completed and verified.
