# BOMI App Hub & BOMI Moments — Implementation Understanding, Gap Analysis and Recommended Sequence

**Status:** Review and planning report. No implementation, migration, hosted change or deployment performed.
**Source basis:** `docs/implementation/BOMI APP HUB/BOMI-engineering-mandate.md`, `Initial-thougths.md`, and read-only inspection of the BOMI repository and `DSams Oven & Table/`.
**Date:** 2 January 2027.

---

## 1. What the mandate asks for

Build a reusable **BOMI App Hub** (catalogue, business-scoped installations, versioned configuration, lifecycle, permissions, audit, website channel/placement/publication framework, versioned deployment API, deployment adapters) and deliver **BOMI Moments** as the first BOMI-native application (events, QR event-specific guest uploads without a BOMI account, private Cloudflare R2 media, moderation, galleries, sharing, downloads, privacy/consent, retention/deletion, monitoring), integrated into the independent D Sams Next.js website through its server-side BFF and registered channel, without merging D Sams into `apps/web`.

Non-negotiable constraints:

- Extend the existing BOMI architecture: NestJS API, PostgreSQL/Supabase with `bomi_app` RLS, exact-node permission grants, append-only audit, private R2, existing versioned APIs.
- No parallel platform, authentication system, database or storage provider.
- Business isolation enforced at API **and** database level; guests need no BOMI account.
- Installation, configuration and website publication are independent authorised operations.
- No provider cost, live integration, hosted migration, production deployment or public/customer upload activation without explicit owner approval.

---

## 2. What already exists (and must be reused, not rebuilt)

| Capability | Existing implementation | Relevance |
|---|---|---|
| Permission catalogue and exact-node grants | `permissions` table (`database/migrations/0002_organisation_hierarchy.sql`), per-domain `*_permission_grants` tables, `requirePermission` / allowlist in `apps/server/src/modules/organisation/application/require-permission.ts`, mapping in `permission-grant-table.ts`, `custom-grants.ts`, `role-templates.ts`, RLS policy pattern in `database/policies/006_grant_administration_rls.sql` | Add `apps_*` and `moments_*` grant tables and permissions using the same pattern. New codes are `duty_scope = 'shared'` and therefore core permissions, not industry-module permissions. |
| Tenant/RLS model | `tenant_id = bomi.current_tenant_id()`, `bomi.is_active_member`, composite `(tenant_id, id)` FKs, `ENABLE` + `FORCE ROW LEVEL SECURITY`, no `DELETE` grants, `bomi.grant_write_allowed` | Copy directly for App Hub and Moments tables. |
| Audit | `audit_events`, `bomi.append_audit_event` (trigger-only), commerce `bomi.record_commerce_audit`, `AuditController` | Add audit triggers/functions per domain; never allow direct request-role audit inserts. Include business/application/installation identifiers in payload. |
| Customer-facing channel and server-to-server authentication | Workstream G: `commerce_storefronts`, `commerce_storefront_domains`, `commerce_storefront_capabilities`, `commerce_storefront_credentials` (HMAC key prefix, encrypted secret, rotation/revocation, nonce replay protection, rate limits), `StorefrontRequestRunner` (signed ingress, sets `bomi.storefront_id` / `bomi.storefront_auth`), `database/functions/004_storefront_commerce.sql`, `027_storefront_commerce_rls.sql` | **This is effectively the existing channel registry + deployment-adapter credential boundary.** Reuse it instead of creating a second channel/auth stack. |
| Signed public API + D Sams BFF | `apps/server/src/api/storefront-public.controller.ts`, `recruitment-public.controller.ts`; D Sams `src/services/bomi/{config,sign,client}.ts` and `/api/storefront/*`, `/api/careers/*` route handlers; BOMI web shared template at `/store/[slug]` | Follow the same signed request contract, timeout/error handling and server-only env handling for Moments deployment API and guest upload BFF calls. |
| Guest public token pattern | Forms: random 32-byte token, SHA-256 hash stored (`public_token_hash`), expiry, `SECURITY DEFINER` `bomi.form_public_get` / `form_public_submit`, `PublicRequestRunner`, BOMI web `/f/[token]` + same-origin API proxy | Direct precedent for event-scoped, revocable, expiring guest upload/gallery tokens without a BOMI account. |
| Private R2 storage | `R2ObjectStorage` (tenant-prefixed key guard, presigned PUT/GET, 25 MB, MIME allowlist), `R2MediaStorage` (private quarantine + public commerce bucket), evidence upload/download service, BOMI web `/api/bomi-media-upload` proxy pattern | Use private bucket/prefix for Moments originals and derivatives; never the public commerce bucket. |
| Commerce moderation/media lifecycle patterns | Media regeneration/orphan inventory/remediation, `MediaMaintenanceDatabasePool`, scheduled/worker maintenance patterns | Reuse for upload-intent cleanup, orphaned R2 deletion, thumbnails/retention jobs where hosted capabilities allow. |
| Validation / contracts / API conventions | `packages/validation` Zod schemas, `packages/contracts`, `ZodValidationPipe`, `ApiException`, OpenAPI decorators, `INFRA`/controller registration in `app.module.ts` | Put App Hub and Moments contracts in these existing packages/modules. |
| Admin UI conventions | `apps/web` Next.js app, hard-coded `nav-config.ts` filtered by `nav-access.ts` permissions, server pages using `apiGet`/`requestBackend`, operating-business context, storefront setup UI patterns | Add App Hub/Moments pages, nav entries and permission rules the same way. |
| Verification infrastructure | Jest unit/static tests, disposable Docker Postgres tests (`scripts/database/*-disposable-test.mjs`), schema ordering in `scripts/database/storefront-commerce-schema.mjs`, Playwright configs | Every migration/policy must be added to schema-order scripts and disposable tests; hosted tests remain separately authorised. |

### 2.1 Gaps (nothing existing covers these)

1. Application catalogue, version metadata, configuration schemas, installations, lifecycle state, per-installation audit.
2. Application/placement capability declarations and channel adapter metadata — the storefront capability enum is commerce-specific and cannot hold app placements.
3. Placement records, placement lifecycle and versioned deployment API.
4. Moments event/category/upload-grant/media/moderation/gallery/share/consent/retention data model.
5. Moments storage pipeline (private originals, validation, thumbnails/processing, retention and deletion jobs, moderation).
6. App-specific permission catalogue entries, grant tables, RLS, role templates.
7. BOMI admin UI for App Hub and Moments; BOMI-hosted guest upload experience.
8. D Sams `/events`, event, upload and gallery pages plus BFF client/routes and placement adapter.
9. Sharing, download, privacy/reporting, monitoring and operational runbooks.

---

## 3. Key architectural decisions to settle before coding

1. **Channel registry: extend the existing storefront registry rather than duplicating it.**
   - Recommended: treat `commerce_storefronts` (+ domains, status, capabilities, credentials) as the v1 customer-facing channel registry; add App Hub–specific tables keyed to `storefront_id` (integration adapter, supported placement types, app capability profiles). Signed deployment and guest APIs use the existing `StorefrontRequestRunner` credential path.
   - Do not add app placement values to the existing `commerce_storefront_capabilities` check constraint; add a separate table.
   - Document “Channel” at API/UI level while physically reusing storefront records; a future non-commerce channel can be added without changing installations/app data because installation is business-scoped, placement references channel.
2. **Installations are not industry-module activations.**
   - `industry_module_activations` is limited to F&B/hospitality/construction and gated by `module-eligibility.ts`. Build `app_installations` separately; gate app operations on an active installation in API and DB helpers. Do not add app keys to “industry modules”.
3. **Application catalogue is migration/governance-controlled.**
   - Seed `bomi.moments` and its version/config schema via migration (like `permissions`); `bomi_app` can read catalogue rows but not write them. This keeps the registry extensible without a runtime “create arbitrary app” surface.
4. **Configuration validation must be typed and versioned.**
   - Keep Zod config schema per app version in `@bomi/validation` (mirrored/declared by version in the catalogue row) rather than accepting arbitrary JSON. Store immutable config versions; config contains no secrets.
5. **Guest upload authorization is token-based, purpose-scoped and hashed at rest.** Follow the forms public-token + `SECURITY DEFINER` pattern; do not reuse the order `x-guest-token` header — define a distinct token/header and validate token type so tokens cannot be swapped across features.
6. **QR URL stability.** Point QR codes at a token-addressed route (e.g. `/events/upload/<token>`), not a slug that can be renamed later; the token resolves to the event and displays its name. If a slug is in the path, treat slug changes as invalidating old QRs or prohibit slug changes after issuance.
7. **Upload transport for mobile photos.** Two valid options; decide before WP03 UI:
   - **A — Browser → channel server (BFF/Next route) → R2 via presigned PUT produced server-side:** browser only talks to the channel origin, no R2 CORS; but Next/Vercel request body limits (~4.5 MB) may require client-side compression/downscale or a smaller cap. Existing `/api/bomi-media-upload` follows this pattern.
   - **B — Browser → presigned R2 PUT directly after BOMI authorises via BFF:** supports larger originals (up to 25 MB), no serverless body bottleneck; requires R2 CORS for channel origins and accepts a short-lived presigned URL in the browser (no BOMI credentials).
   - Either way, metadata confirmation must verify object type/size server-side and guard against orphaned objects.
8. **Thumbnails/image processing and content safety.** No image-processing dependency exists today (`sharp` not installed) and no content-safety provider is approved. Decide: add a small image library and process synchronously on confirm (safe first release volumes) vs queue/worker (hosted worker not yet verified); keep content safety as manual moderation gating publication initially, with a provider adapter deferred pending owner approval. Do not silently introduce external paid services.
9. **D Sams repository governance.** `DSams Oven & Table/` is a nested, untracked Git repository inside the BOMI working tree. WP04 requires changes there, while the mandate says exclude it from pushes unless explicitly authorized. Agree commit/branch/push ownership per work package before WP04; keep BOMI and D Sams commits separate.
10. **Programme registration/documentation.** Follow repository conventions: add package/scope registration and WP acceptance records under `docs/implementation/`, append migrations to schema-order scripts, update Prisma schema with migration changes, reconcile `deferred-scope-register.md` and migration register; do not create a parallel documentation system.

---

## 4. Recommended implementation approach by work package

### WP01 — Integration ecosystem foundation

**Data model (additive migration, next free number `0099`):**
- `apps` (or `app_catalogue`): stable key (`bomi.moments`), name, description, icon/asset reference, publisher, origin (`bomi_native`/third-party/business), category, lifecycle status, availability, eligibility, supported channels/placement types, pricing metadata (no billing), created/updated timestamps.
- `app_versions`: `(app_id, version)`, config schema JSON, required permissions, supported placement types, contract version, lifecycle status.
- `app_installations`: `tenant_id`, `business_id`, `app_id`, installed version, status (`installed`, `configured`, `active`, `suspended`, `uninstalled`), installed_by/at, config pointer, uninstalled/suspended metadata; unique active installation per business+app; composite tenant FKs.
- `app_installation_config_versions`: immutable versioned JSON config + schema/version + actor + reason/timestamp; current pointer on installation.
- `apps_permission_grants`: exact-node grants, same structure/constraints/RLS as other domains; validation trigger restricting to `apps.*` codes.
- Permission catalogue inserts (`duty_scope='shared'`): `apps.catalogue.read`, `apps.install`, `apps.manage`, `apps.configure`, `apps.placements.manage`, `apps.publish`, `apps.uninstall` (deterministic UUIDs following existing pattern).

**Server/API:**
- New `modules/app-hub/application` + `api/app-hub.controller.ts`; register in `app.module.ts`.
- Endpoints: list/get catalogue; list/get installations; install (idempotent, `apps.install`); update configuration (validate against app version Zod schema, append config version, `apps.configure`); lifecycle transitions (`suspend`, `reactivate`, `uninstall`) with safe rules — uninstall preserves data/history; no delete; `active`/`configured` semantics; audit records.
- Update `require-permission.ts` allowlist, `permission-grant-table.ts`, `custom-grants.ts`, `role-templates.ts` (business admin/app manager bundles), and access UI permission grouping if code lists are hard-coded.

**RLS/policies (`040_app_hub_rls.sql`):**
- `REVOKE ALL FROM PUBLIC`; `GRANT SELECT, INSERT, UPDATE` only where needed (catalogue read-only); `ENABLE` + `FORCE RLS`; operator policies require active membership + selected tenant + exact grants; helpers for installation eligibility (`bomi.app_installation_active(...)`, grant checks); triggers append audit via a `bomi.record_app_hub_audit`-style function or generic change triggers. Add composite tenant FKs to prevent cross-tenant references.

**UI:** `/apps` catalogue + `/apps/[installationId]` management/config/lifecycle pages, nav entry and `nav-access.ts` rule (`apps.catalogue.read`/`apps.manage`), operating-business scoped.

**Tests/evidence:** unit tests for config validation/state transitions; disposable DB RLS tests for two businesses installing independently, config isolation, invalid config rejection, cross-business access denial, audit rows, uninstall retention; HTTP validation/auth tests. Deliver registration guide for future apps and WP01 acceptance report.

### WP02 — Deployment and placement framework

- Extend channel metadata keyed to storefronts (`app_channels`/profiles + placement-type capability table; register D Sams and the shared BOMI storefront template as channels with adapter identifiers and supported placement types).
- Tables: `app_placements` (business, installation, channel/storefront, placement type, config, publication status, version, actor/timestamps), placement version history; capability validation (app supports + channel supports + installation active) both API and DB trigger. States: draft, configured, ready for publication, published, suspended, unpublished.
- Lifecycle API: create/update placement, validate, publish/unpublish/suspend with `apps.placements.manage`/`apps.publish`; publication never implied by installation; unpublish leaves installation/data intact.
- Versioned deployment API over the signed storefront ingress, e.g. `GET /api/v1/storefront/apps/deployments`, returning only published placements for the authenticated storefront/business with app key/version, public config projection (never raw privileged config/secrets), placement type/config/contract version. RLS public policies keyed to `bomi.current_storefront_id()` similar to commerce public read policies.
- D Sams deployment adapter: server-side BFF fetch of deployments; a finite renderer registry mapping `(appKey, placementType, contractVersion)` to approved React components/routes; conditional navigation item; no remote code/JS injection. Unpublished placement hides the experience.
- Tests: capability rejection, install ≠ publish, draft not visible, publish visible, unpublish without uninstall, channel/business isolation, credential isolation, adapter renders approved placement, shared-template compatibility.

### WP03 — BOMI Moments application

**Data model (plan WP05 needs in the initial schema so later migrations stay additive):**
- `moments_permission_grants` + catalogue permissions (`moments.events.manage`, `moments.media.moderate`, `moments.gallery.manage`, `moments.media.download`, plus read codes as required) and RLS (`041_moments_rls.sql`).
- `moments_event_categories` (installation-scoped, seeded defaults: birthday, wedding, anniversary, corporate, graduation, celebration, other; configurable).
- `moments_events`: installation/business/tenant, name, celebrant/organizer, category, date, optional time, description, public slug (unique per channel/tenant), upload status (open/closed), gallery status (draft/published/unpublished/suspended), access policy (public/restricted/private), timestamps/actor.
- `moments_upload_grants`: event, token hash, purpose/scope, status active/revoked, expiry, issued/revoked by/at; QR regenerates/revokes.
- `moments_media`: event/installation/business/tenant, storage provider/bucket/object key (tenant-scoped), original filename, MIME, size, checksum, uploader reference (grant id), moderation status (pending/approved/rejected/hidden), processing status (pending/processing/ready/failed), retention metadata, soft deletion, idempotency key unique per event.
- `moments_media_derivatives`: thumbnail/processed object references, status/failure.
- `moments_gallery_share_links`: event, token hash, access mode/scope (view/download), expiry, status, actor (WP05 behavior, schema early).
- `moments_consents` / privacy notice version reference; `moments_media_reports` (removal/privacy requests); `moments_deletion_jobs` or reuse maintenance pattern.
- SQL functions (`011_moments.sql`): public token resolution/validation/rate limiting (generic rate-limit helper over existing counter table or new function), token-scoped reads/inserts via `SECURITY DEFINER` with strict argument/tenant checks; audit triggers.

**Server/API:**
- Authenticated `/api/v1/moments/...`: event CRUD, activate/suspend, open/close uploads, regenerate/revoke upload grants, QR URL content, moderation queue and decisions, gallery publish/unpublish, media list/detail, retention/delete actions, failure visibility.
- Guest/public endpoints (token-authorised, via `PublicRequestRunner` and/or signed storefront ingress for D Sams BFF): get event upload context (event name, instructions, availability, notice version), create upload intent, confirm upload, gallery list/view with approved media only, token-scoped share access.
- Storage: private R2 only (`R2ObjectStorage` / private bucket or tenant/installation/event prefix; never commerce public bucket), file type/size validation (magic bytes + allowlist), rate limits, deduplication/idempotency, processing/thumbnails, controlled media delivery (server-proxied or short-lived signed GET; never permanent public URLs or raw storage paths in client).
- BOMI web UI: events admin, QR display/download, moderation, gallery publish; **BOMI-hosted mobile-first guest upload page** (camera capture + existing photo selection + preview/confirm + clear errors) so the app operates independently of D Sams. Camera must be user-initiated after page load; `capture="environment"` file input is the most reliable baseline with optional `getUserMedia` where supported; HTTPS required.

**Tests:** disposable DB RLS/isolation (business, event, guest token cross-event, expired/revoked, closed uploads, moderation visibility), upload validation, R2 adapter tests, QR/token tests, mobile browser tests.

### WP04 — D Sams customer-facing integration

- Extend D Sams `src/services/bomi` with Moments/deployment client using existing `requestBomiStorefront`/`signStorefrontRequest` and error mapping; keep secrets server-only; no direct DB access.
- Pages: `/events` (only placements/public events approved for listing), `/events/[slug]` (approved event info, gallery according to publication/access, upload entry only when uploads open), `/events/[slug]/upload` (or token route) mobile guest flow; navigation item rendered only when a published `navigation_item` placement exists.
- BFF route handlers for guest upload operations (authorised with signed storefront credential + event upload token, validated business/channel binding) and gallery reads; preserve existing D Sams routes, design, storefront commerce and recruitment integration; no mixed demo data for live moments.
- Gallery responsive across 360/390/430 px + tablet/desktop; loading/empty/error/unavailable-image states; permitted downloads respecting auth; no storage paths.
- Tests: BFF unit tests, mock/live-gated integration tests, mobile Playwright, regression checks for existing D Sams pages/commerce, credential-boundary checks.

### WP05 — Sharing, governance and operational readiness

- Share-link UI/API (generate, revoke, expiry, public/restricted/private, view/download scope; never admin/upload rights), restricted gallery access.
- Individual downloads (and bulk download implemented or explicitly documented and owner-accepted as a limitation).
- Consent/privacy notice versioning and per-upload acceptance evidence; reporting/removal request flow and moderation queue; retention policy configuration.
- Deletion/retention jobs covering Postgres metadata, R2 originals and derivatives, tombstoning/audit and failure tracking; event archive/delete rules; retry-safe processes.
- Monitoring/audit coverage for required events with redaction of tokens/signed URLs; failure handling for all listed failure modes; documented operational runbooks (business + technical) and consolidated verification/acceptance matrix/GO-NO-GO report.

---

## 5. Recommended sequence

The mandate's WP order is correct and should be kept. Refine into commit-sized increments:

0. **Read-only baseline and decisions (short):**
   - Formal gap analysis and architecture decision record (channel reuse, installation model, upload transport, image processing/content safety, D Sams repo handling, permission codes).
   - Confirm protected-operation gates and migration numbering/registration path. No hosted changes.
1. **WP01 Foundation:** migration + functions + RLS → validation/contracts → server module/API → permission wiring/role templates → tests (unit + disposable RLS/HTTP) → BOMI web catalogue/management UI → docs/acceptance report. Gate review before treating WP02 as accepted.
2. **WP02 Deployment/placement:** channel metadata/capabilities → placements schema/lifecycle → deployment API via signed ingress → D Sams adapter skeleton + shared-template compatibility → tests/evidence. Gate review.
3. **WP03 Moments:** schema incl. WP05-ready fields + permissions/RLS/SQL functions → server event/upload/moderation/media modules and R2 integration → processing/retention foundations → BOMI admin UI + standalone guest upload experience → tests. Gate review.
4. **WP04 D Sams integration:** BFF client/routes → events/event/upload/gallery pages + placement rendering → responsive/polish/error states → end-to-end + regression + security boundary tests. Gate review.
5. **WP05 Production readiness:** share/download/consent/removal → retention/deletion jobs → monitoring/audit/failure handling → security/privacy review → operational docs → consolidated verification, acceptance matrix and final report.

**Dependency notes:**
- WP02 install/placement work depends on WP01 installation records; WP03 core event/upload can start after WP01 schema/API is stable, but gallery publication depends on WP02 placement concepts.
- Design the WP03 schema with WP05 fields (share links, consent, reports, retention, derivatives) from the start; implement WP05 UI/behaviour later. This avoids destructive schema churn and respects the sequence.
- WP04 must not start customer-facing work until WP02/WP03 contracts are fixed and accepted; its BFF/adapter scaffolding can be prepared in parallel after those contracts exist.
- Tests and acceptance evidence are part of each WP, not deferred to the end.

---

## 6. Risks, constraints and open owner decisions

1. **Immediate event timing:** the referenced 3 January 2027 birthday event is tomorrow. A complete, secure 5-WP flow cannot be production-verified before then, and hosted migrations/deployment/live customer uploads each require explicit owner authorisation. Per the mandate, do not make the event depend on an unverified deployment and do not compress security gates. Any use of Moments for that event would require an explicitly scoped exception/owner decision and would still be blocked by hosting/R2/D Sams deploy gates.
2. **D Sams nested repo / push exclusion:** WP04 necessarily edits D Sams, which is currently untracked/nested in the BOMI tree and excluded from pushes by the mandate unless authorised. Agree ownership and commit/push plan first.
3. **Upload transport/hosting limits:** serverless request body limits vs 25 MB photos; R2 CORS for direct uploads; client-side compression tradeoff.
4. **Image processing/queueing:** no image dependency installed; hosted queue/workers not yet verified; thumbnail/retention jobs may need a hosting decision or synchronous first-release design.
5. **Content safety provider:** no provider approved (external provider/live effects require owner approval); first release relies on validation + explicit moderation gate.
6. **Existing platform residuals unchanged by this programme:** R9 open, `authority_limits` non-enforcement, queue/worker hosted verification, monitoring exporter not configured, public media/CDN not provisioned, R2 retention/restore evidence incomplete. Do not claim they are closed.
7. **Storefront capability enum coupling:** app channel capabilities must not be forced into the commerce capability check constraint; use new tables and document the channel abstraction.
8. **Guest token/secrets hygiene:** tokens hashed at rest, no tokens/signed URLs in logs, short expiry/rotation, distinct token types per purpose.
9. **Ownership/approval gates:** hosted migrations, production secrets, new paid services/providers, production deployment, public page publication and enabling live customer uploads all remain explicit owner gates.

---

## 7. Definition of “correct” evidence per gate

Each WP report must include: implementation summary; files/areas changed; migrations/policies/functions; API/frontend changes; permissions/RLS; tests added/run with results; security and regression findings; documentation; outstanding defects/limitations; explicit ACCEPTED/NOT ACCEPTED decision. Business isolation, installation-vs-publication independence, guest-token scoping/revocation, private media delivery, moderation visibility, D Sams BFF credential boundary, mobile/responsive behaviour and existing D Sams regression must be demonstrated with reproducible evidence — local/disposable results must not be represented as hosted production proof.
