# BOMI Storefront Commerce — SC-INT-PRE-01 owner review follow-up report

**Date:** 15 December 2026
**Package:** SC-INT-PRE-01 owner review follow-up
**Mode:** Local implementation/tests only; hosted read-only only; no commit/push/merge/deploy/hosted SQL
**Status:** Local implementation and follow-up evidence **ACCEPTED BY OWNER** 15 December 2026 (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`); acceptance reconciled 16 December 2026 to the implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (see §11); historical local-only/hosted-pending status below describes the review stage. Hosted verification and retained limitations are recorded separately; separate defect `SC-DEF-001` is open.

---

## 1. Findings and changes

1. **Legacy public-media remediation:** added `media-remediation.ts`, `media-remediation-cli.ts`, wrapper `scripts/database/storefront-media-public-remediation.mjs`, storage method `quarantineLegacyPublicObject`, dry-run-by-default report and apply guards; owner runbook added.
2. **External URL lifecycle:** added strict external URL validation and raster image MIME allowlist; external URLs remain pending until explicit approval, are stored as references only (never fetched/proxied/mirrored server-side), and unsafe schemes/credentials/IP literals/private/local hostnames/non-443 ports/SVG etc. are rejected at creation and again at approval. UI/docs clarified; tests added.
3. **Migration 0035 security:** **superseded by final security review** (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md`) — custom GUC boundary removed; dedicated maintenance owner/caller roles, dedicated `DATABASE_URL_MAINTENANCE` pool, explicit revokes/grants and retention-enforcing expire `(uuid, integer)` implemented and adversarially tested.
4. **Fixture SQL review:** reviewed hierarchy IDs, FK/constraint compatibility, day numbering, timezone/cutoff/capacity semantics, quote resolver compatibility, idempotency and reversal; validation checklist below (SQL not executed).

## 2. Legacy media remediation design and tests

See `BOMI-STOREFRONT-COMMERCE-LEGACY-MEDIA-REMEDIATION-001.md`. Policy:
- `approved + public` valid paths → preserved untouched.
- `pending` → copy public object to private quarantine, verify copy, delete public copy, update record bucket/key to quarantine, audit; later normal Approve can publish (or Reject/Withdraw cleanup).
- `approved + private` → move to private quarantine preserving approved/private state; no longer public.
- `withdrawn/rejected` → delete public copy, preserve record metadata, verify anonymous GET no longer accessible, insert audit; retries recognise prior audit and avoid repeat deletion/audit.
- invalid path/unknown state → manual review, untouched.
- Dry-run performs inventory/report and optional read-only anonymous GET verification; apply requires `HOSTED_EXECUTION_APPROVED=1`, exact `--confirm-public-bucket`, public base URL, storage config and admin DB URL. Report includes counts and object-level outcomes with tenant/keys/anonymous status/errors.

**Tests:** `media-remediation.spec.ts`, `r2-media-storage.spec.ts`, `media-remediation-cli.spec.ts` (all passed locally).

## 3. External URL lifecycle decision

**Decision: constrained reference-only workflow (not server-fetched/proxied).**
- Validation at creation and approval: HTTPS only, no credentials, default HTTPS port only (empty or 443), hostname required, no IP literals (IPv4/IPv6), no localhost/local/internal/home.arpa/lan/intranet/corp hostnames, max 1024 chars, no control/whitespace chars; content type restricted to `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif` (SVG rejected).
- Server does **not** fetch, proxy, mirror or verify remote MIME/size/redirects/availability. It stores the URL as an external reference; no server-side SSRF request is made. Tests assert `fetch` is never called during create/approve/preview.
- Pending external URL is hidden from public catalogue until explicit `commerce.media.write` approval. Approval changes BOMI status to approved (no R2 copy); visibility requires approved+public and link to published product.
- Reject/withdraw only change BOMI status/visibility; BOMI cannot delete the third-party object. If the external resource becomes unavailable, `StorefrontImage` shows its existing fallback alt/brand placeholder; no automatic health probing. Admin must verify the remote image/rights out-of-band before approval (rights note encouraged). This limitation is documented in admin/business/infrastructure docs.
- No server-side SSRF; residual risk is admin/visitor browser requesting a public HTTPS host chosen by admin/business representative; MIME/size/redirect behavior of the remote host is not server-validated. If stronger verification is later required, owner must approve a separately designed fetch/proxy with SSRF protections.

## 4. Migration 0035 security review (final revision)

Superseded by `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md`. Summary:
- No custom GUC or caller-controlled context flag is trusted.
- Dedicated `bomi_media_maintenance_owner` NOLOGIN/BYPASSRLS function owner (SELECT/UPDATE on commerce_media only); `bomi_media_maintenance` NOLOGIN caller role with EXECUTE only; owner-created maintenance login role used solely via `DATABASE_URL_MAINTENANCE`.
- `PUBLIC`, `bomi_app`, `bomi_login` have no EXECUTE; ordinary app sessions cannot invoke even with old GUC set/context cleared; maintenance login requires `SET LOCAL ROLE bomi_media_maintenance`. Pre-existing function ACLs (including simulated legacy `bomi_login` grants) are reconciled on both functions; only the maintenance caller role and function owner retain effective EXECUTE. Table-only `REVOKE ALL ON TABLE public.commerce_media FROM PUBLIC` was removed (unnecessary; existing app/RLS privileges unchanged).
- Functions SECURITY DEFINER, `search_path=pg_catalog`, schema-qualified; expire requires `(uuid, integer retention_hours)` and `created_at` older than retention; approved/external/recent protected.
- Scheduled service uses dedicated maintenance pool; skips safely when `DATABASE_URL_MAINTENANCE` absent; missing migration logs error and core request paths unaffected.

## 5. Fixture SQL validation checklist (not executed)

- IDs verified read-only against hosted staging: state Ebonyi `f6b72f08-d6c9-438f-9377-0f1315463bd2`, LGA Abakaliki `800dc9b4-18e7-4f75-b50b-dab3c1906d79`, locality Achara Nkaleke `77bb6596-f701-4d24-926f-5c6198d72d93` (community, only row for name in that LGA); storefront/tenant/business/zone IDs and Smoke zone attributes match.
- Day-of-week: `0..6` = Sunday..Saturday (`Intl` short weekday mapping in `time.ts` and UI array agree); 7 daily slots 09:00–17:00.
- Time semantics: slot times interpreted in storefront timezone `Africa/Lagos`; `requestedFor` must be ISO with offset; lead time 30 min applies always; 15-min cutoff applies only when requested date is today (same-day, now+cutoff > start); future-date requests ignore same-day cutoff. Capacity 5 per slot/day; zone per-slot capacity null; `assertSlotAvailable` uses slot capacity and counts non-cancelled/rejected orders for that slot date.
- Quote resolver compatibility: locality-level coverage matches only when address `localityId` matches; same state/LGA but other locality refused (`delivery_unavailable`); active slot presence required; fee `50000` minor, minimum `0`, free threshold `null`; delivery total = subtotal + 50000.
- Idempotency: coverage insert guarded by NOT EXISTS unique key; slots guarded by NOT EXISTS matching active day/start/end; optional point/name guard + capability `ON CONFLICT DO UPDATE`; transaction wraps fixture.
- Foreign keys: coverage references existing state/LGA/locality and zone/storefront/tenant; slots reference zone/tenant; optional point references storefront/user_account; all match schema constraints (coverage_level locality requires locality, LGA derives state/lga).
- Safe reversal: UPDATE fixture slots to `withdrawn` (preserves FK/audit references), DELETE coverage area (no quote/order FK to area), optional point withdraw + capability disable; separate DELETE slot snippet checks no quotes/orders reference slot.
- Owner assumptions to confirm before executing: run as owner/admin DB role (bypasses RLS); code with SC-INT-PRE-01 level-aware resolver is deployed before hosted quote test; public media base URL/R2 config complete; requested test timestamp future >30 min inside 09:00–17:00 WAT and not relying on same-day cutoff (or choose time after cutoff satisfied); existing hosted quote/order counts still 0 or owner accepts evidence; no real customer data; optional collection SQL remains commented unless separately authorized.

## 6. Updated tests and exact results

- New/changed tests run locally: `media-url.spec.ts`, `media-lifecycle.spec.ts` (external lifecycle), `media-remediation.spec.ts`, `media-remediation-cli.spec.ts`, `r2-media-storage.spec.ts` (legacy move), `storefront-security-maintenance.service.spec.ts`.
- Full Jest: `pnpm test` → **76 passed suites, 12 skipped; 340 passed tests, 53 skipped; 393 total** (skipped suites are env-gated DB suites; storefront DB suites run via disposable harness).
- Disposable PostgreSQL suite: `pnpm test:storefront-disposable` → **110/110 checks passed**, 4 Jest suites / 25 tests passed including ACL reconciliation, legacy `bomi_login` grants, non-superuser migration admin/ownership-transfer/rerun checks, temporary schema `CREATE` revocation, and fresh/rerun hardening assertions for `anon`/`authenticated`/`service_role`/`PUBLIC`, function ACLs, table privileges, and maintenance-role execution paths.
- Playwright resilience (local mock API): **9/9 passed** including external image fallback; demo **4/4** and workspace docs **2/2** passed.
- `pnpm typecheck` and `pnpm build` passed; ESLint/Prettier changed TS/TSX files passed; `git diff --check` exit 0.
- CLI wrapper safety check: invoking `--apply` without `--confirm-public-bucket` was refused with exit 2 before any DB/R2 connection (no hosted contact).

## 7. Remaining risks

- Hosted legacy remediation not executed (owner runbook provided); actual legacy public object inventory unknown until owner runs dry-run. External media referenced by approved records remains third-party availability risk.
- Migration 0035 still not applied to hosted staging (owner review/apply required); scheduled cleanup degrades safely until applied.
- Fixture SQL not executed; hosted storefront remains old release/no fixture until owner authorization/deployment.
- Strict HTTP 404 streaming-boundary remediation remains separate UX/SEO task.
- Legacy remediation relies on `DATABASE_ADMIN_URL` and R2 credentials; owner must secure report files (they contain object keys/public paths/tenant ids, no secrets).
- No live R2/hosted network writes were performed; local verification uses mocks/disposable PostgreSQL.

## 8. Confirmation

All work remained local. No hosted SQL, hosted DB/schema/RLS/data mutation, hosted R2 upload/copy/delete, deployment, commit, push, merge, payments, notifications, environment/credential change or D Sams modification occurred. Hosted contact was read-only GET/read-only DB checks only (previous report). No fixture SQL, migration SQL or remediation script was executed against hosted staging.

## 9. Owner acceptance addendum (15 December 2026)

Owner accepted SC-INT-PRE-01 local implementation, migration 0035 security design/implementation, disposable PostgreSQL verification, local regression testing, product-media quarantine/approval implementation, delivery/collection availability enforcement, and public-media remediation/orphan-inventory tooling as local implementation. See `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`.

Hosted staging migration/verification is separately authorised and recorded separately; local acceptance does not imply Supabase administrative role prerequisites, hosted maintenance credentials or `DATABASE_URL_MAINTENANCE` pooler compatibility. Historical limitations in §§1–8 remain preserved.

## 10. Hosted staging migration 0035 addendum (15 December 2026)

Migration 0035 was subsequently applied and security-verified on hosted staging under owner authority; see `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`. Historical §7 statement that 0035 was not applied described the earlier local review stage. Maintenance login/`DATABASE_URL_MAINTENANCE`, fixture SQL and hosted R2 remediation remain separate owner-controlled actions.

## 11. Final staging deployment and acceptance reconciliation addendum (16 December 2026)

The SC-INT-PRE-01 application package was committed/pushed/deployed to staging at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (commits `86e91b7`, `3a08ed5`, `c4c1e24`, `5fee48c`); Render healthy/246 OpenAPI paths (deployment ID not independently retrieved), Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY; hosted media lifecycle 13/13, delivery 7/7, responsive browser/reliability 17/17, security regression 7/7; final local Jest 77/344 (397 total). Owner acceptance is reconciled to this implemented and verified staging scope (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`). Historical §7 limitations are retained and updated: synthetic fixture (1 coverage area + 7 active slots) and 2 open synthetic quotes remain staged; hosted R2 remediation not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cleanup inactive; positive collection with active point, delivery-disabled negative and hosted timeout/503 injection not hosted-tested; Render deployment ID not independently retrieved; no hosted order/payment/notification journey; production readiness/full commerce activation not implied. Strict HTTP 404 remains a **separately tracked open defect `SC-DEF-001`** (`BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`), not part of SC-INT-PRE-01 acceptance and not reopening it; it must be resolved before any production-ready declaration. No hosted mutations, fixture alterations, synthetic-record removal, maintenance credentials or provider activation were performed in this reconciliation.
