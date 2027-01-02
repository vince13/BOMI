# BOMI App Hub — WP02 Deployment and Placement Framework — Implementation and Acceptance Report 001

**Date:** 2 January 2027
**Work package:** WP02 — Deployment and placement framework
**Status:** ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (owner decision, 2 January 2027)
**Authorization:** Owner WP02 implementation authorization (following WP01 local foundation acceptance), 2 January 2027
**Scope boundary:** Local implementation, local migrations, disposable verification and local D Sams adapter changes only. No hosted migration, deployment, D Sams push/merge/deploy, public website publication or production change was performed.

---

## 1. What was implemented

### A. Storefront-backed channel registration
- Added BOMI-owned seed registry `app_channel_adapters` with approved adapters `dsams_nextjs` and `bomi_shared_storefront` and their supported placement types (migration-seeded, read-only to `bomi_app`).
- Added `app_channels` metadata keyed to the existing `commerce_storefronts` row (channel identity and signed authentication remain the existing storefront credential/HMAC system). Channel records are business/tenant scoped, storefront-unique, adapter-associated and status-bearing; a trigger verifies the storefront belongs to the same tenant/business and is not archived.
- Added `app_channel_placement_capabilities` for per-channel capability declarations, validated against the approved adapter's supported placement types by trigger. No values were added to `commerce_storefront_capabilities` and existing commerce storefront behaviour is preserved.
- Added operator APIs for available storefronts, channel adapters, channel registration, channel listing and capability updates; added App Hub UI at `/apps/channels`.
- Existing commerce RLS was extended only by additive SELECT policies for app placement managers/publishers so they can see storefront metadata needed for channel/placement management and deployment; commerce tables/functions were not modified destructively.

### B. Application placement model
- Added `app_placements` with business-scoped installation and channel associations, name, placement type, status, current version, `public_config`, `internal_config`, timestamps/actors.
- Supported placement types: `dedicated_page`, `page_section`, `navigation_item`, `embedded_component`, `contextual_action`.
- Added typed Zod configuration schemas per placement type for public configuration (strict, safe site paths/keys/labels) and a strict operator-only internal configuration schema. Unknown keys and secret-like fields are rejected.
- Added immutable configuration history `app_placement_versions` and append-only lifecycle history `app_placement_events`.
- Added `bomi.app_placement_compatible()` enforcing application-to-channel compatibility: same tenant/business, installation not uninstalled, active channel, enabled channel capability, app version supported placement types, adapter supported placement types, catalogue supported channel type, published/available application.
- Database trigger enforces identity immutability, monotonic versions, permitted state transitions and compatibility/publication preconditions (publication also requires an active application installation).

### C. Publication lifecycle
- Status model implemented: `draft`, `configured`, `ready_for_publication`, `published`, `suspended`, `unpublished`.
- Distinct operations and permissions: installation/configuration/activation remain WP01; channel/placement creation/configuration/readiness require `apps.placements.manage`; publish/suspend/unpublish require `apps.publish`.
- Installing or activating an application never publishes a placement; a placement must be configured, marked ready and explicitly published.
- Unpublishing removes a placement from the deployment contract without uninstalling the application or deleting configuration/history/data.
- Suspending a placement or suspending the application installation removes it from the public deployment contract; resuming/reactivating restores it when compatibility remains valid.
- All channel/placement operations are audited (`app.channel_registered`, `app.channel_capabilities_updated`, `app.placement_created`, `app.placement_config_updated`, `app.placement_ready`, `app.placement_published`, `app.placement_suspended`, `app.placement_unpublished`).

### D. Versioned deployment API
- Added signed storefront endpoint `GET /api/v1/storefront/apps/deployments`, authenticated exclusively by the existing `StorefrontRequestRunner` HMAC credential pipeline (no second credential system).
- Returns `contractVersion: "v1"`, channel identity/adapter metadata and only published, publicly visible placements for the authenticated storefront/business.
- Structural safe projection: only `public_config`, app identity/version and placement version are selected; `internal_config` is never selected or returned.
- Public visibility helper (`bomi.app_placement_public_visible`) and RLS restrict public reads to published placements on active channels/storefronts with active installations, published app versions, enabled capabilities and active approved adapters.
- Unregistered channel returns 404 `app_channel_not_registered`; missing/unknown/invalid signatures return 401; drafts/configured/ready/unpublished/suspended placements are excluded.

### E. D Sams adapter (local only, unpushed)
- Added independent D Sams server-side BFF client `src/services/bomi/deployments.ts` using existing signed BOMI storefront client, with strict contract normalization and fail-closed empty behaviour.
- Added `src/lib/app-placement-contract.ts` with a finite approved app/placement/contract registry; navigation items are derived only from published `navigation_item` placements for approved contracts and safe relative paths.
- Added finite React component registry `src/components/apps/app-placement-registry.tsx` for approved BOMI Moments placement types (no arbitrary remote JavaScript/HTML execution; unknown app/contract returns nothing).
- Integrated placement-controlled navigation into the existing D Sams root layout and `SiteHeader` (desktop and mobile), preserving existing navigation/commerce when no deployment is configured.
- Local D Sams commit: **`2c59397`** (not pushed, not merged, not deployed).
- Full D Sams events/upload/gallery pages remain WP04.

### F. BOMI App Hub UI
- Added `/apps/channels` channel registry page with channel registration form and per-channel capability editor.
- Extended `/apps/[id]` installation page with per-installation website placements list and draft creation form.
- Added `/apps/placements/[id]` placement detail page with typed configuration form, public/internal config display, lifecycle actions, configuration versions and publication history.
- Updated navigation (`App channels`) and same-origin API proxy PATCH support for placement configuration and channel capabilities.

## 2. Existing infrastructure reused

- Existing storefront registry (`commerce_storefronts`, domains, credentials) and `StorefrontRequestRunner` signed HMAC authentication (no parallel channel auth/credentials).
- Existing app permission model (`apps_permission_grants`, exact-node business grants, `requirePermission` / `permissionGranted` / operating-business scope), WP01 installation model/audit helpers.
- Existing FORCE RLS conventions, composite tenant/business FKs, grant/immutability trigger patterns, audit infrastructure.
- Existing NestJS `AuthorisedRequestRunner`, `AuthGuard`, `ZodValidationPipe`, controller registration, shared contracts/validation packages.
- Existing D Sams BFF client (`requestBomiStorefront` / `signStorefrontRequest`), layout/header and site-navigation structures.
- Existing disposable PostgreSQL + NestJS HTTP verification framework.

## 3. Files changed

### Database
- Added `database/migrations/0100_app_placements.sql` — adapters seed, channels, capabilities, placements, placement versions/events, integrity triggers.
- Added `database/functions/011_app_placements.sql` — compatibility helper, storefront-session helpers, public visibility helpers.
- Added `database/policies/041_app_placements_rls.sql` — FORCE RLS on six new tables, operator/public policies, additive read policies on catalogue/versions/installations/commerce storefronts/domains.
- Updated `database/prisma/schema.prisma` — six matching WP02 models.
- Added `scripts/database/app-hub-wp02-disposable-schema.mjs` and `scripts/database/run-app-hub-wp02-http.mjs`; `pnpm test:app-hub-wp02`.

### Server/shared/web
- Updated `packages/validation/src/app-hub.ts` (+ `app-hub.spec.ts`) and `packages/contracts/src/app-hub.ts` with WP02 schemas/types.
- Updated `apps/server/src/modules/app-hub/application/app-hub.ts` (exported shared helpers) and added `app-placements.ts`.
- Added `apps/server/src/api/apps-placements.controller.ts` (operator channel/placement API + signed deployment controller); registered in `app.module.ts`.
- Added `apps/server/test/app-hub-wp02-http-database.spec.ts`.
- Updated `apps/web/src/lib/app-hub.server.ts`, nav config/access, API proxy.
- Added web pages `/apps/channels`, `/apps/placements/[id]`; extended `/apps/[id]`.
- Added web components `ChannelRegistrationForm`, `CapabilityEditor`, `CreatePlacementForm`, `PlacementConfigForm`, `PlacementActions`.
- Updated `tests/app-hub.spec.ts` (nav `/apps/channels` and publisher visibility).

### D Sams (separate local repo commit `2c59397`, unpushed)
- `src/services/bomi/deployments.ts`, `src/services/bomi/deployments.test.mjs`.
- `src/lib/app-placement-contract.ts`.
- `src/components/apps/app-placement-registry.tsx`.
- `src/app/layout.tsx`, `src/components/layout/site-header.tsx`, `package.json` (test list).

## 4. Verification executed and results

| Check | Command | Result |
|---|---|---|
| WP02 disposable PostgreSQL 16 + NestJS HTTP + signed storefront + RLS suite | `node scripts/database/run-app-hub-wp02-http.mjs` | **PASS — 6/6 tests** |
| WP01 disposable suite regression | `node scripts/database/run-app-hub-wp01-http.mjs` | PASS — 5/5 tests (preserved) |
| Validation/static tests | `npx jest packages/validation/src/app-hub.spec.ts tests/app-hub.spec.ts apps/server/test/permission-grant-table.spec.ts --runInBand` | PASS |
| Full BOMI Jest suite | `npx jest --runInBand` | PASS — 148 suites passed (36 skipped/DB-gated), 686 tests passed (232 skipped) |
| Workspace typecheck + Prisma validate | `pnpm typecheck` | PASS — all 9 workspace projects |
| BOMI web production build | `pnpm --filter @bomi/web build` | PASS |
| BOMI lint | `pnpm lint` | PASS — 0 errors, 1 pre-existing unrelated warning (`StorefrontImage.tsx`) |
| Existing storefront commerce disposable regression | `node scripts/database/storefront-commerce-disposable-test.mjs` | **PASS — 149/149 checks** |
| D Sams unit tests | `npm test` in `DSams Oven & Table` | **PASS — 90/90 tests** (includes new deployment normalization/navigation gating tests) |
| D Sams typecheck | `npm run typecheck` | PASS |
| D Sams production build | `npm run build` | PASS |
| D Sams lint (changed files) | `npx eslint <changed files>` | PASS — no issues in WP02 files (repo has unrelated pre-existing lint errors in checkout-page.tsx) |

### Disposable evidence coverage (verification requirements 1–13)

1. **Channel registration/business association** — storefronts list scoped to business; register channel 201 with storefront/business/adapter/domain metadata; duplicate refused; cross-business storefront refused; business/tenant listing isolated.
2. **Channel capability validation** — invalid adapter refused; invalid placement type refined; incompatibly typed placement refused (`placement_not_compatible`); disabling capability removes published placement from deployment even though placement status remains published; restoring capability restores availability.
3. **Application placement compatibility** — app version supported placement types, adapter support, channel capability, channel type supported by app and active installation validated by API and database trigger (direct incompatible insert rejected 23514).
4. **Installation independent of publication** — after install/config/activate and channel registration, deployment returns `placements: []`; only explicit publish adds a placement.
5. **Draft placements not public** — draft creation/configuration/ready states all return empty deployment placements; signed direct session query returns only published visible placements.
6. **Authorized publication** — `apps.placements.manage` can create/configure/ready but cannot publish (403); `apps.publish` publishes and deployment returns approved placement with app identity, version, contract version and placement version.
7. **Unpublication without uninstalling** — unpublish requires `apps.publish`; deployment excludes placement; installation remains active and placement history/versions retained.
8. **Suspension behaviour** — placement suspend/resume hides/restores public placement; installation suspend hides placements even with placement status published; installation reactivate restores.
9. **Deployment API authentication** — missing headers/unknown key/bad signature 401; unregistered storefront 404 `app_channel_not_registered`; registered credential returns channel-bound contract 200.
10. **Safe public configuration projection** — deployment response contains only validated `publicConfig`; JSON asserted not to contain `internalConfig`, `internalNote`, `cacheSeconds` or operator values; secret-like internal config keys rejected.
11. **Cross-business/cross-channel isolation** — A1 deployment excludes A1b/A2/B1 placements; A1b deployment includes only its own; A2 includes only A2; B1 returns its own empty list; cross-business channel registration/placement access denied; RLS/FORCE RLS verified and no DELETE/immediate table privilege escalation.
12. **D Sams adapter integration** — strict normalization tests, malformed contract/placement rejection, approved-only navigation derivation (safe paths, sorted positions, unknown app/contract excluded), finite renderer registry typechecked and built; layout/header integration preserves existing navigation in demo mode.
13. **Existing storefront regression** — full storefront commerce disposable suite 149/149 PASS; full BOMI Jest suite PASS.

### Audit/event evidence

- Audit actions verified for channel registration, capability update, placement creation, configuration, readiness, publication, suspension and unpublication with business/installation/channel/placement metadata.
- Placement detail events verified for created/configured/ready/published/suspended/unpublished and configuration version history (v1 and v2 retained).

## 5. Outstanding issues and limitations

- Hosted migration of `0099` and `0100` is not performed (protected gate). Migration register records WP02 files as prepared/local only.
- D Sams channel registration for the real hosted D Sams storefront is an operator action after hosted migration/deployment authorisation; the migration seeds adapters, not tenant-specific channel rows. Local disposable tests register channels through the real API.
- D Sams WP02 adapter is prepared and locally tested/committed (`2c59397`) but not pushed, merged, deployed or published; full Moments pages/upload flow are WP04.
- D Sams repository has pre-existing lint errors in unrelated checkout component; WP02 changed files lint clean. Existing D Sams behavior/build/tests pass.
- No dedicated operator API/UI for suspending/retiring a channel itself was added in WP02; placement publication/unpublication and installation suspension are implemented and tested. Channel status exists and is enforced for registration/publication visibility.
- WP03–WP05 not started. Existing platform residuals remain open and unclaimed.

## 6. Acceptance recommendation

**Owner decision (2 January 2027): WP02 ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Owner accepted the channel registry, capability validation, placement model/versioning, publication lifecycle, signed deployment API, isolation evidence and local D Sams adapter commit `2c59397`; existing commits `49cb438`, `5f0106b`, `5a18dfc` and D Sams `2c59397` preserved. The absence of a dedicated channel suspend/retire operator interface is recorded as a known limitation for lifecycle follow-up and does not block WP02 acceptance. Hosted migration remains unapplied; no production-readiness claim is made.
