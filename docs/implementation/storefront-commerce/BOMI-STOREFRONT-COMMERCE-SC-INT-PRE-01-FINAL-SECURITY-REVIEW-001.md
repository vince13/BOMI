# BOMI Storefront Commerce — SC-INT-PRE-01 final security review

**Date:** 15 December 2026
**Scope:** Migration 0035 authorization boundary, legacy R2 orphan-object reconciliation, adversarial disposable tests
**Mode:** Local implementation and disposable PostgreSQL tests only; no hosted SQL/mutations/deploy/commit/push
**Status:** Migration security design/implementation **OWNER-ACCEPTED** 15 December 2026; hosted staging migration 0035 **APPLIED AND VERIFIED** 15 December 2026; SC-INT-PRE-01 acceptance reconciled 16 December 2026 to implemented and verified staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`). Historical review-stage status/evidence below preserved; hosted security regression recheck passed 7/7; maintenance login/`DATABASE_URL_MAINTENANCE` remains unconfigured and scheduled cleanup inactive; separate defect `SC-DEF-001` (missing storefront HTTP 200 → 404) is open and outside this migration's scope.

---

## 1. Original authorization weakness (confirmed)

The previous 0035 design relied on:

- `bomi.media_cleanup='on'` transaction-local custom GUC,
- absence of `user_account_id`/`tenant_id`/`storefront_id` context,
- execution granted to `bomi_app`.

**Finding:** PostgreSQL custom GUCs are user-settable by ordinary roles; `SET LOCAL` limits transaction lifetime, not caller identity. An ordinary `bomi_app` database connection could set `bomi.media_cleanup='on'`, leave/clear application context, and (because function EXECUTE was granted to `bomi_app`) invoke both cleanup functions. Disposable adversarial test confirms an app-role connection can execute `SET LOCAL bomi.media_cleanup='on'`; after revision the same function calls are denied by database privilege. No SQL injection path is known in current application code, but the DB authorization boundary was caller-controlled and failed least privilege/defence-in-depth.

**Additional finding fixed:** the earlier `storefront_media_quarantine_expire(uuid)` did not itself verify the retention window; a maintenance caller holding a recent pending media UUID could expire it early. The revised signature is `(target_media uuid, retention_hours integer)` and enforces `created_at < now() - make_interval(hours => retention_hours)` plus retention range `1..720` inside the function.

---

## 2. Revised authorization architecture

- **No custom GUC or caller-controlled context flag is trusted for authorization.** `bomi.media_cleanup` is removed from the migration, maintenance service and tests.
- Authorization is by **dedicated database roles** and explicit function EXECUTE grants only:
  - `bomi_media_maintenance_owner` — NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, **BYPASSRLS**; owns both SECURITY DEFINER functions; granted only `SELECT, UPDATE` on `public.commerce_media` (no INSERT/DELETE); not granted to any login/app role.
  - `bomi_media_maintenance` — NOLOGIN group/caller role, NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOINHERIT/NOBYPASSRLS; no table privileges; granted only `USAGE` on schema `bomi` and `EXECUTE` on the two cleanup functions.
  - Owner-created login role (suggested `bomi_media_maintenance_login`) — LOGIN, NOSUPERUSER/NOCREATEDB/NOCREATEROLE/NOINHERIT/NOBYPASSRLS; granted only `bomi_media_maintenance`; credentials stored only in server-side `DATABASE_URL_MAINTENANCE`; ordinary app roles `bomi_app`/`bomi_login` are never granted this role.
- **Function security:** SECURITY DEFINER with fixed `SET search_path = pg_catalog`; tables/functions schema-qualified (`public.commerce_media`, `pg_catalog.*`). `PUBLIC`, `bomi_app` and `bomi_media_maintenance` have all function privileges revoked; only `bomi_media_maintenance` receives EXECUTE.
- **ACL reconciliation:** `CREATE OR REPLACE FUNCTION` preserves pre-existing ACLs (especially on the existing candidates function), so migration 0035 explicitly reconciles both functions via `pg_proc.proacl`/`aclexplode`: revokes PUBLIC immediately, revokes every existing grantee other than the function owner-to-be and the maintenance caller group (including legacy `bomi_login` or any other custom role grants), performs explicit revokes for `PUBLIC`/`bomi_app`/`bomi_media_maintenance`, grants EXECUTE only to `bomi_media_maintenance`, then transfers ownership. Temporary `CREATE` on schema `bomi` granted for ownership transfer is revoked immediately after both transfers; the owner retains only `USAGE` on `bomi`. The table-only `REVOKE ALL ON TABLE public.commerce_media FROM PUBLIC` was removed as unnecessary; existing application table grants/RLS are unchanged and only the two maintenance roles have their table privileges revoked before the owner receives `SELECT, UPDATE`.
- **Service path:** `StorefrontSecurityMaintenanceService` uses `MediaMaintenanceDatabasePool` reading only `DATABASE_URL_MAINTENANCE` (no fallback to `DATABASE_URL_APP`/`DATABASE_URL`; max pool 1; configurable connect/query timeouts default 10s/30s with safe fallback). Each media cleanup transaction runs `SET LOCAL ROLE bomi_media_maintenance`, calls candidates, deletes private R2 objects, calls expire, commits. If `DATABASE_URL_MAINTENANCE` is absent, cleanup logs `storefront.media_quarantine_cleanup_skipped` reason `maintenance_database_not_configured` and does not use app credentials. Security cleanup continues on the app pool under `bomi_app`.
- **Row protection:** candidates return only `status='pending' AND bucket <> 'external' AND created_at < now() - retention`; expire updates only `id=target AND status='pending' AND bucket <> 'external' AND created_at < cutoff`. Approved, private-approved, withdrawn, external and non-expired media cannot be returned or expired.

---

## 3. Database roles, ownership and grants

Migration file: `database/migrations/0035_storefront_media_quarantine_cleanup.sql` (accepted locally; **hosted staging applied and verified 15 December 2026** — see `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`; historical review stage was local-only).

| Role | Attributes | Table privileges | Function privileges | Other |
|---|---|---|---|---|
| `bomi_media_maintenance_owner` | NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS | `SELECT, UPDATE` on `commerce_media` only | Owners of both functions (owner execute inherent) | `USAGE` on `bomi` only (temporary `CREATE` revoked after ownership transfers); `USAGE` on `public` |
| `bomi_media_maintenance` | NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS | none (explicitly revoked) | EXECUTE on `storefront_media_quarantine_candidates(integer)` and `storefront_media_quarantine_expire(uuid, integer)` only | USAGE on `bomi` |
| Owner-created `bomi_media_maintenance_login` (not created by migration) | LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS | none | none directly; member of `bomi_media_maintenance` (NOINHERIT requires `SET LOCAL ROLE`) | used only via `DATABASE_URL_MAINTENANCE` |
| `bomi_app` / `bomi_login` | existing | existing commerce grants/RLS | explicit revoke on cleanup functions | explicit revoke of any membership in maintenance roles; no membership in maintenance roles |

Owner setup SQL after migration (owner/admin action; not executed in this package; replace password through secure secret process, never paste into docs/chat):
```sql
CREATE ROLE bomi_media_maintenance_login
  LOGIN PASSWORD '<owner-secret>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
GRANT bomi_media_maintenance TO bomi_media_maintenance_login;
-- Render env: DATABASE_URL_MAINTENANCE=postgresql://bomi_media_maintenance_login:<secret>@<host>:<port>/<db>
```
Role creation/ownership prerequisites were verified with a disposable **non-superuser** migration admin (`NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT BYPASSRLS`) and fresh/rerun migration paths:
- Admin needs `CREATEROLE` + `BYPASSRLS` (or owner-precreated roles) to create the `BYPASSRLS` function-owner role; `BYPASSRLS` is required because PostgreSQL only lets roles with `BYPASSRLS`/superuser create `BYPASSRLS` roles.
- Admin must control the `bomi` schema/`commerce_media` table (or own the database/schema) to create the schema/table grants and functions.
- Admin must be able to `SET ROLE bomi_media_maintenance_owner` (role membership with `SET` option) for the ownership transfer; the disposable admin membership is provisioned with `WITH ADMIN OPTION, INHERIT TRUE, SET TRUE`.
- Rerunning 0035 over existing functions already owned by `bomi_media_maintenance_owner` additionally requires inherited owner privileges (`INHERIT TRUE` on that membership or equivalent); migration admin with `NOINHERIT` and `SET` only can apply freshly but cannot replace owner-owned functions on rerun without `SET ROLE`/`INHERIT`. This is documented as an admin prerequisite.
- Pre-existing maintenance roles with unsafe attributes fail closed (migration raises an exception with exact required attributes) rather than invoking superuser-only `ALTER ROLE` attribute changes.
No fallback to `bomi_app` credentials is implemented.

---

## 4. Adversarial disposable PostgreSQL tests and exact outcomes

`pnpm test:storefront-disposable` ran against a disposable local PostgreSQL container only: **110/110 checks passed**, embedded Jest **4 suites / 25 tests passed**.

Migration 0035 authorization checks (all PASS):
- Functions granted only to `bomi_media_maintenance`; `bomi_app`, `bomi_login` and `PUBLIC` lack execute; `bomi_app` cannot become maintenance/owner role (`SET ROLE` denied).
- Legacy ACL regression: direct `EXECUTE` grants to `bomi_login` (both functions), another custom `bomi_legacy_app_role`, and `PUBLIC` on candidates are simulated; migration ACL reconciliation removes all of them (`has_function_privilege` false) and leaves only `bomi_media_maintenance` and the function owner effective. `aclexplode` confirms ACL rows contain only owner and maintenance caller role, no PUBLIC.
- Non-superuser migration admin checks: admin has `NOSUPERUSER CREATEROLE BYPASSRLS`; can create a NOLOGIN BYPASSRLS owner role; fresh migration transfers both function owners to `bomi_media_maintenance_owner`, then revokes temporary schema `CREATE` while retaining `USAGE`. Fresh migration, fresh migration rerun, non-superuser fresh migration, and non-superuser migration rerun all pass explicit catalog/ACL/permission assertions: owner owns both functions with schema `USAGE` and no `CREATE`; `bomi_app`/`bomi_login`/`anon`/`authenticated`/`service_role`/`PUBLIC` lack execute; ACL rows contain only owner + maintenance role with no unexpected grants or memberships; owner has only `SELECT, UPDATE` table privileges; actual maintenance-login `SET LOCAL ROLE` calls execute both functions with eligible-only filtering and retention bounds `1..720` rejecting `0`, `721`, and `NULL`.
- Maintenance caller has no direct `commerce_media` SELECT/UPDATE/DELETE; function owner is NOLOGIN/NOSUPERUSER BYPASSRLS with only SELECT/UPDATE; functions owned by dedicated owner, SECURITY DEFINER, fixed `search_path=pg_catalog`.
- Ordinary app login with `SET LOCAL ROLE bomi_app` plus `SET LOCAL bomi.media_cleanup='on'` and cleared context cannot invoke candidates or expire (permission denied); cannot set role to `bomi_media_maintenance` or owner.
- Anonymous/unprivileged login cannot invoke either function.
- Maintenance login without `SET LOCAL ROLE bomi_media_maintenance` is denied (NOINHERIT); maintenance caller still cannot directly SELECT `commerce_media`.
- Trusted maintenance role can list pending old candidates from tenant A and B with tenant ownership preserved; approved/external/recent records excluded.
- Expire succeeds for tenant A eligible old pending record; approved/external/non-expired records return false; tenant B pending and approved/recent remain unchanged.
- Unit test `storefront-security-maintenance.service.spec.ts` verifies dedicated maintenance pool, `SET LOCAL ROLE bomi_media_maintenance`, no GUC, skip logging when `DATABASE_URL_MAINTENANCE` absent, and safe missing-migration error logging.
- Full Jest: **76 passed suites, 12 skipped; 340 passed tests, 53 skipped; 393 total**; focused new/affected suites all passed; `pnpm typecheck` and `pnpm build` passed; ESLint/Prettier changed TS/TSX files passed; `git diff --check` exit 0; CLI wrapper rejected `--orphan-inventory --apply` with exit 2 before any DB/R2 connection.

---

## 5. Connection-pooler compatibility analysis

- **Local/disposable Postgres:** dedicated login role + group role + `SET LOCAL ROLE` works transaction-locally (verified).
- **Render:** server process can hold `DATABASE_URL_MAINTENANCE` as a separate secret env var; no Vercel/browser exposure. Provider supports additional env vars. The maintenance pool is independent (`max: 1`) and never used by request runners. If env var is unset, scheduled cleanup is skipped; no fallback to app pool.
- **Supabase connection:** `DATABASE_ADMIN_URL` observed in local `.env.local` uses Supabase pooler host on port 5432 with admin username; hosted `DATABASE_URL_APP` is expected to use app role. Supabase supports custom Postgres roles and connection credentials; owner must verify whether the specific Supabase pooler mode (transaction vs session) accepts the custom maintenance login role. Assuming standard Postgres role/password behavior:
  - `SET LOCAL ROLE bomi_media_maintenance` is transaction-local, so transaction-pooler connection pinning works for the whole cleanup transaction; role resets at transaction end.
  - If Supabase transaction pooler rejects custom login roles or custom-role auth, use a direct/session-mode Supabase connection string (owner-provided) for `DATABASE_URL_MAINTENANCE`; no application behavior change because service only performs one transaction per scheduled run.
  - Because maintenance transaction includes R2 deletes between DB calls, it holds a DB connection/transaction briefly; pool max 1 and hourly interval bound impact; on Render free instance, service sleep/scheduling limits remain hosting-specific and should be reviewed separately. Cleanup is idempotent and fail-safe if interrupted.
- **Not applied/configured:** no hosted env or SQL changed; owner must create login role, apply revised 0035, and set `DATABASE_URL_MAINTENANCE` separately.

---

## 6. Legacy R2 orphan-object inventory approach

**Can objects exist without a `commerce_media` record?** Yes: upload intent issued then upload succeeded but metadata create failed/abandoned; approval copy succeeded but DB update/audit failed before/despite compensation; legacy/manual operations or DB record removal/retention. Therefore both public and private quarantine locations can contain orphan objects under managed prefixes.

**Implemented dry-run-only mode:** `media-orphan-inventory.ts` + CLI flag `--orphan-inventory` (mutually exclusive with `--apply`; no apply mode). Runs read-only S3 `ListObjectsV2` (paginated, default limit 2000/bucket) and read-only DB queries; never calls copy/delete/put/update/insert. Never automatically deletes orphan/unknown objects.

Owner command (after building server; requires R2 read/list credentials/database admin URL; no hosted execution in this package):
```bash
node scripts/database/storefront-media-public-remediation.mjs \
  --orphan-inventory --report /secure/owner-tmp/media-orphan-inventory.json
```
(No `HOSTED_EXECUTION_APPROVED` needed; inspect plan before any future separately authorized cleanup.)

Classification:
- `linked_approved_media` — exact `(bucket, object_key)` record with `status=approved`, `visibility=public`; includes product-link count/published-link count for context.
- `linked_unpublished_media` — record exists but pending/private-approved/withdrawn or non-public state.
- `orphaned_no_database_record` — valid managed tenant object key with no matching `commerce_media` row for that bucket; notes if same object_key exists under a different bucket.
- `unknown_ownership_or_unsafe_path` — key outside valid tenant managed prefix, tenant/key ownership mismatch, unsafe/unknown path; includes tenant if parseable.

Report counts/object outcomes include bucket, key, size, last-modified, classification, tenant/media/business/status/visibility/publicPath/link counts and notes. **Shared evidence bucket safety:** when quarantine defaults to `R2_BUCKET` shared with private evidence, listing is scoped per known tenant to `<tenant>/commerce-quarantine/` prefixes via read-only `SELECT id FROM tenants`, so evidence object keys are not enumerated. Never automatically deletes objects whose ownership/status cannot be established.

---

## 7. Updated migration and test files

- `database/migrations/0035_storefront_media_quarantine_cleanup.sql` — dedicated roles/owner, no GUC, explicit grants/revokes, expire `(uuid, integer)` retention enforcement.
- `apps/server/src/infrastructure/database/media-maintenance-database-pool.ts` — new dedicated maintenance pool (`DATABASE_URL_MAINTENANCE`).
- `apps/server/src/bootstrap/app.module.ts`, `storefront-security-maintenance.service.ts` — use maintenance pool/role, skip if unconfigured.
- `apps/server/src/modules/commerce/application/media-lifecycle.ts` — call expire with retention hours.
- `apps/server/src/modules/commerce/application/media-orphan-inventory.ts` + spec — dry-run orphan inventory.
- `apps/server/src/modules/commerce/application/media-remediation.ts` / CLI updates — `--orphan-inventory` mode.
- `apps/server/src/infrastructure/storage/r2-media-storage.ts` + spec — `listObjects` pagination; legacy storage methods.
- `.env.example` — `DATABASE_URL_MAINTENANCE` documentation.
- `scripts/database/storefront-commerce-disposable-test.mjs` — role/privilege/adversarial/cross-tenant/retention checks.
- `docs/...LEGACY-MEDIA-REMEDIATION-001.md` — orphan inventory + maintenance identity notes.

---

## 8. Remaining risks

- Dedicated role migration and login role are not applied to hosted staging; owner must review/apply with the verified admin prerequisites (CREATEROLE + BYPASSRLS or precreated roles; schema/table control; membership/SET on `bomi_media_maintenance_owner`, plus INHERIT for idempotent rerun) and create maintenance login role/password and `DATABASE_URL_MAINTENANCE` in Render. If the hosted admin cannot be a member of the owner role, owner/admin must provision roles and apply via an authorized admin/superuser path.
- Supabase pooler custom login role behavior must be verified by owner; direct/session-mode connection fallback is documented.
- `bomi_media_maintenance_owner` has BYPASSRLS and table UPDATE on `commerce_media`; it is NOLOGIN and not granted to any app/login role, but must be treated as a privileged role (owner-controlled).
- Orphan inventory is dry-run read-only; orphan deletion requires a separate owner-approved procedure per object.
- Hosted legacy remediation/orphan inventory not executed; owner must review reports before mutating hosted storage.
- Legacy media remediation and fixture SQL remain owner-controlled unexecuted procedures.
- No hosted SQL, env changes, deploy, commit/push/merge occurred.

---

## 9. Confirmation

All work remained local and hosted read-only (no hosted connection/mutation performed in this review). No migrations were applied to hosted Supabase, no hosted SQL executed, no hosted R2 objects enumerated/copied/deleted/mutated, no deployment/commit/push/merge, no env/credential changes, no payment/notification/D Sams changes. Tests used disposable local PostgreSQL and mocks only.

## 10. Hosted staging application addendum (15 December 2026)

Migration 0035 was applied transactionally to hosted staging after backup and preflight; postflight verified role attributes, function ownership, schema `USAGE`/no `CREATE`, owner `SELECT/UPDATE` table privileges, maintenance EXECUTE-only ACLs, denied application roles/PUBLIC, retention bounds and protected media. Applying admin `postgres` is non-superuser; session-local `createrole_self_grant='set,inherit'` was required for creator membership options and left expected migration-admin memberships (no app login memberships). No maintenance login, `DATABASE_URL_MAINTENANCE`, hosted R2 mutation, application deployment or production change occurred in that migration mandate. Historical note: hosted application behaviour at that stage remained the prior deployment; it was subsequently deployed at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06` and verified with hosted media lifecycle 13/13, delivery 7/7, browser 17/17 and security regression 7/7 (final hosted security regression confirmed migration 0035 roles/ownership/ACLs/schema/retention and API tenant isolation). Migration 0035 remains applied and must **not** be reapplied. No maintenance login/`DATABASE_URL_MAINTENANCE` exists; scheduled cross-tenant cleanup is inactive; hosted R2 legacy-media/orphan remediation was not performed. Separate open defect `SC-DEF-001` (missing storefront HTTP 200 → 404) is outside this migration's scope and must be resolved before production-ready declaration.
