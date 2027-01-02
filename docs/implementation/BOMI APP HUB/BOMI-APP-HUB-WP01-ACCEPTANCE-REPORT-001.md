# BOMI App Hub — WP01 Integration Ecosystem Foundation — Implementation and Acceptance Report 001

**Date:** 2 January 2027
**Work package:** WP01 — Integration ecosystem foundation
**Status:** ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (owner acceptance decision, 2 January 2027)
**Authorization:** Owner GO decision and controlled execution instruction, 2 January 2027 (`docs/implementation/BOMI APP HUB/` authorization input)
**Scope boundary:** Local implementation, local migrations and disposable verification only. No hosted migration, no deployment, no production data, no D Sams change and no live customer-facing upload was performed or authorised by this report.

---

## 1. What was implemented

- BOMI application catalogue and registry (`app_catalogue`), seeded with `bomi.moments` as the first BOMI-native application.
- Versioned application registry (`app_versions`) with lifecycle status, current version, declared configuration schema reference/version, required permissions, supported placement types and contract version.
- Business-scoped application installations (`app_installations`) with `installed`, `configured`, `active`, `suspended` and `uninstalled` states. Update availability is derived from the published current version.
- Typed, versioned configuration (`app_installation_config_versions`): immutable configuration rows, Zod validation against the installed version's declared schema, defaults normalisation, per-update version numbers and change history.
- Installation lifecycle history (`app_installation_events`): append-only installed/configured/version_changed/activated/suspended/reactivated/uninstalled events.
- Corrected lifecycle semantics: installation is distinct from configuration and activation; unsafe transitions are rejected by both API and a database trigger; uninstall is non-destructive and terminal for that installation record; reinstall after uninstall creates a new record.
- Application permissions `apps.catalogue.read`, `apps.install`, `apps.manage`, `apps.configure`, `apps.placements.manage`, `apps.publish`, `apps.uninstall` with a dedicated exact-node `apps_permission_grants` table, RLS, grant-administration triggers and role template `business_apps_admin`.
- Audit events via `bomi.record_app_hub_audit` for installation, configuration changes, version changes, activation, suspension, reactivation and uninstallation; permission grant changes use the existing `bomi.record_organisation_change()` trigger.
- BOMI App Hub management interface in `apps/web`: navigation item, `/apps` catalogue and installations page, `/apps/[id]` installation detail/configuration/lifecycle/history page, install/configure/lifecycle client actions, and same-origin API proxy support.
- Automated tests: validation unit tests, permission/navigation static tests, and a disposable PostgreSQL + real NestJS HTTP + RLS verification suite.
- Disposable schema bundle and runner (`scripts/database/app-hub-wp01-disposable-schema.mjs`, `scripts/database/run-app-hub-wp01-http.mjs`, `pnpm test:app-hub-wp01`).

## 2. Existing infrastructure reused

- Existing tenant/business hierarchy, `bomi_app` request role, `ENABLE` + `FORCE ROW LEVEL SECURITY`, composite `(tenant_id, id)` foreign-key isolation.
- Existing permission catalogue, exact-node grant model, `requirePermission` / `permissionGranted`, `operation-business` scope enforcement, grant administration helpers (`grant_write_allowed`, `reject_inactive_owner`, `reject_unknown_organisation_scope`), effective-permission union, operating-context discovery.
- Existing audit-event table/append path and API audit filters.
- Existing NestJS `AuthorisedRequestRunner`, `AuthGuard`, `ZodValidationPipe`, `ApiException` conventions, OpenAPI controller registration.
- Existing Zod/contracts packages and existing web app shell, permission-aware navigation, API proxy, toast and UI primitives.
- Existing disposable Docker PostgreSQL verification pattern.

No parallel authentication, authorization, storage or audit system was created. No industry-module activation row is used as an application installation.

## 3. Files changed

### Database
- Added `database/migrations/0099_app_hub_foundation.sql` — permissions, tables, indexes, constraints, grant trigger, installation integrity trigger, seeded `bomi.moments` catalogue and version `1.0.0`.
- Added `database/functions/010_app_hub.sql` — `bomi.current_actor_holds_apps_permission`, `bomi.record_app_hub_audit`, and app-aware `bomi.actor_has_operational_grant_for_business` / `bomi.authorised_operating_contexts`.
- Added `database/policies/040_app_hub_rls.sql` — FORCE RLS policies, privileges (catalogue SELECT-only to `bomi_app`, no DELETE, immutable configuration/events).
- Updated `database/prisma/schema.prisma` — six matching App Hub models.

### Server and shared packages
- Added `packages/validation/src/app-hub.ts` and `app-hub.spec.ts`; exported from `packages/validation/src/index.ts`.
- Added `packages/contracts/src/app-hub.ts`; exported from `packages/contracts/src/index.ts`.
- Added `apps/server/src/modules/app-hub/application/app-hub.ts`.
- Added `apps/server/src/api/apps.controller.ts`; registered in `apps/server/src/bootstrap/app.module.ts`.
- Updated permission/policy plumbing: `require-permission.ts`, `permission-grant-table.ts`, `list-effective-permission-grants.ts`, `role-templates.ts`, `operating-hierarchy-list-filter.ts`, `health.controller.ts`.
- Added `apps/server/test/app-hub-wp01-http-database.spec.ts`.

### Web
- Added `apps/web/src/lib/app-hub.server.ts`.
- Added `apps/web/src/app/(app)/apps/page.tsx` and `apps/web/src/app/(app)/apps/[id]/page.tsx`.
- Added `apps/web/src/components/app-hub/{InstallAppButton,AppConfigForm,InstallationActions}.tsx`.
- Updated `nav-config.ts`, `nav-access.ts`, `app/api/bomi/[...path]/route.ts` and `access-admin.server.ts`.

### Tests, scripts and documentation
- Added `tests/app-hub.spec.ts`; extended `apps/server/test/permission-grant-table.spec.ts`.
- Added `scripts/database/app-hub-wp01-disposable-schema.mjs` and `scripts/database/run-app-hub-wp01-http.mjs`; added `test:app-hub-wp01` to root `package.json`.
- Added `docs/implementation/BOMI APP HUB/BOMI-APP-HUB-PROGRAMME-IMPLEMENTATION-REPORT-001.md`, `BOMI-APP-HUB-ACCEPTANCE-MATRIX-001.md` and this report.
- Updated implementation, migration and approval registers.

## 4. Migration head and register convention confirmed

- Latest pre-existing migration: `0098_bl_03_business_and_tenant_lifecycle.sql` (confirmed in `database/migrations/` and `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`).
- WP01 additive migration number: **`0099`** (`0099_app_hub_foundation.sql`), helper function file `010`, policy file `040`; no existing file renumbered or edited.
- Migration is **prepared/local only**. It has not been applied to any hosted or production database.

## 5. Verification executed and results

| Check | Command | Result |
|---|---|---|
| Validation unit tests | `npx jest packages/validation/src/app-hub.spec.ts --runInBand` | PASS — 1 suite, 3 tests |
| Static App Hub/permission/navigation tests | `npx jest tests/app-hub.spec.ts apps/server/test/permission-grant-table.spec.ts packages/validation/src/app-hub.spec.ts --runInBand` | PASS — 3 suites, 10 tests |
| Disposable PostgreSQL 16 + NestJS HTTP + RLS suite | `node scripts/database/run-app-hub-wp01-http.mjs` | PASS — 1 suite, 5 tests |
| Workspace typecheck | `pnpm typecheck` | PASS — all 9 workspace projects; Prisma schema valid |
| Web production build | `pnpm --filter @bomi/web build` | PASS |
| Full Jest suite (DB-URL-gated suites skipped as designed) | `npx jest --runInBand` | PASS — 148 suites passed (35 skipped); 683 tests passed (226 skipped) |

### Disposable database evidence covered

The disposable suite used real PostgreSQL, real `bomi_app`/`bomi_login` roles, real JWT/HMAC authentication sessions and the real NestJS HTTP app. It verified:

1. Catalogue listing shows seeded `bomi.moments` v1.0.0 with schema/placement metadata; unauthorized actors and operating-context mismatches are denied (403).
2. Unauthorized actors cannot install; an `apps.install`-only actor installs without configuration; an initial configuration additionally requires `apps.configure`; duplicate live installation is refused (409).
3. Two businesses in the same tenant independently install the same application with different configurations; a second tenant also installs independently.
4. Invalid/unknown configuration keys and oversized upload limits are rejected (400 `configuration_invalid`) with no configuration row or status change; valid updates create immutable versions; prior versions remain; cross-business read/write of installation/config returns 404.
5. Lifecycle: activation before configuration is refused; configured → active → suspended → reactivate works; configuration is refused while suspended; upgrade to a newly published current version updates version and records history; uninstall requires `apps.uninstall` (manage-only actor denied), retains configuration versions and events, blocks later configuration, and allows reinstall as a new record while preserving the uninstalled record.
6. Cross-tenant isolation: other-tenant actors cannot read/update installation or config (404); direct RLS session visibility is limited to the actor's business grants.
7. Database enforcement: all six tables have RLS and FORCE RLS; `bomi_app` cannot insert catalogue rows, delete installations, or update immutable configuration versions; a non-`apps.*` permission cannot be inserted into `apps_permission_grants` (trigger rejects 23514).
8. Audit: `app.installed`, `app.configuration_updated`, `app.activated`, `app.suspended`, `app.reactivated`, `app.version_changed`, `app.uninstalled` rows exist with business/app identifiers; grant changes have the existing trigger audit path.
9. App-only grants contribute to authorised operating-business discovery (`/api/v1/auth/operating-contexts`).

## 6. Security and business-isolation findings

- Catalogue/version rows are read-only to `bomi_app`; only reviewed migrations seed them.
- Every installation/configuration/event table is tenant-scoped with composite tenant/business FKs and exact business-scoped app permissions in both API and RLS.
- Configuration is validated by declared Zod schema reference; unknown keys and unbounded values fail closed; no secret fields accepted.
- Uninstall does not delete configuration, history or future application data; there is no DELETE grant on App Hub tables.
- Installation identity fields and invalid state transitions are protected by a BEFORE trigger; uninstalled records are terminal.
- No hosted database, credential, deployment or D Sams change was made. Existing platform residuals (R9, `authority_limits`, hosted worker/queue, monitoring exporter, R2 retention) are unchanged and not claimed closed.

## 7. Outstanding issues and limitations

- Hosted migration application, hosted verification and deployment are not performed; explicit owner authorisation is required.
- Revocation of non-industry custom grants through the existing access UI remains limited to the existing generic/module paths; `apps.*` grants are grantable through the existing Grant permissions flow and role template, and audited, but a dedicated App Hub grant-revocation UI is not added in WP01 (matching current commerce/recruitment custom-grant behaviour). No business operation relies on this omission; database revocation via the grant table/administration path remains possible.
- Application version comparisons use text version comparison for `updateAvailable` display; WP01 ships one version and a controlled test version. No semantic-version ordering feature beyond current-version flag was built.
- Placements, channel capabilities, moments events/media/uploads/moderation and D Sams pages are WP02–WP05 and are not implemented here.

## 8. Acceptance recommendation

**Owner decision (2 January 2027): WP01 ACCEPTED — LOCAL FOUNDATION ACCEPTANCE.** The owner accepted the catalogue/registry, business-scoped installations, typed/versioned configuration, lifecycle and immutable history, permissions/grants, RLS/FORCE RLS, audit integration, management interface and disposable/HTTP verification. WP02 is authorised to proceed. Hosted migration `0099` remains unapplied and no hosted release or production-readiness claim is made.
