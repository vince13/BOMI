# BOMI Storefront Commerce — SC-INT-PRE-01 owner acceptance record 001

**Date:** 15 December 2026 (owner acceptance); reconciled to final deployed staging verification and commit `5fee48c24429a33deccfd25f586da6aba70c3b06` on 16 December 2026
**Package:** SC-INT-PRE-01 — Commerce Integration Readiness Remediation
**Decision authority:** BOMI owner mandate of 15 December 2026, reconciled under owner direction to record acceptance against the final deployed staging commit
**Acceptance scope:** **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**. Acceptance applies only to the implemented and verified SC-INT-PRE-01 scope recorded below. It does not imply production readiness or full commerce activation, and it does not resolve the separately tracked missing-storefront HTTP 404 defect (`SC-DEF-001`).
**Migration 0035:** Applied transactionally and verified on hosted staging on 15 December 2026; **do not reapply**.

---

## 1. Owner acceptance decisions recorded

| Decision item | Owner decision | Date |
| --- | --- | --- |
| SC-INT-PRE-01 local implementation | **ACCEPTED** | 15 December 2026 |
| Migration 0035 security design and implementation | **ACCEPTED** | 15 December 2026 |
| Disposable PostgreSQL migration verification | **ACCEPTED** | 15 December 2026 |
| Local regression testing | **ACCEPTED** | 15 December 2026 |
| Product-media quarantine and approval implementation | **ACCEPTED** | 15 December 2026 |
| Delivery and collection availability enforcement | **ACCEPTED** | 15 December 2026 |
| Public media remediation and orphan-inventory tooling | **ACCEPTED as local implementation only; hosted R2 activity not executed** | 15 December 2026 |
| Hosted staging deployment and verification of SC-INT-PRE-01 at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06` | **ACCEPTED — implemented and verified staging scope** | 15 December 2026 (reconciled to final staging evidence 16 December 2026) |

The acceptance is limited to the items above. It is not production acceptance, does not activate payments/notifications/real customer commerce, and does not close any outstanding limitation in §4.

---

## 2. Accepted evidence

### 2.1 Local implementation and verification (preserved)

- Local implementation remediation: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-IMPLEMENTATION-001.md`.
- Final migration security design/review: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md`.
- Owner follow-up/fixture and external-media constraints: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-FOLLOWUP-001.md`.
- Legacy public-media remediation runbook and orphan inventory: `BOMI-STOREFRONT-COMMERCE-LEGACY-MEDIA-REMEDIATION-001.md`.
- Migration 0035: `database/migrations/0035_storefront_media_quarantine_cleanup.sql` — dedicated NOLOGIN roles, explicit ACL reconciliation, temporary schema `CREATE` revoked after ownership transfer, retention-enforcing functions and owner-only `SELECT, UPDATE` table privileges.
- Disposable PostgreSQL verification: `pnpm test:storefront-disposable` — **110/110 script checks passed**; embedded Jest **4 suites / 25 tests passed**.
- Final local regression after the deployment fixes: `pnpm test` **77 passed suites, 12 skipped; 344 passed tests, 53 skipped; 397 total**; local Playwright resilience **9/9**, storefront demo **4/4**, workspace docs **2/2**; `pnpm typecheck`, `pnpm build`, ESLint, Prettier and `git diff --check` passed.

### 2.2 Hosted staging migration 0035 and security evidence

- Hosted staging project `wadhuazwjgyvdcfceunu`, migration applied transactionally on 15 December 2026 after backup `.local/backups/bomi-staging-2026-12-15T20-44-30-385Z.dump` (2.7 MB; Supabase Free has no PITR).
- Exact migration SHA-256: `6d392079fc54add77f6322ceab7657ac0f5152966668d81f710f44a6c52a376e`.
- Migration file was not modified for hosted application. Because hosted `postgres` is non-superuser with empty `createrole_self_grant`, the applying transaction used session-local `SET LOCAL createrole_self_grant='set,inherit'`; expected migration-admin memberships on the maintenance roles remain an owner-controlled prerequisite, with no app/login role memberships.
- Hosted post-commit security verification passed: dedicated maintenance owner/caller role attributes, function ownership, `SECURITY DEFINER` with `search_path=pg_catalog`, schema `USAGE`/no `CREATE`, owner `SELECT/UPDATE` only on `commerce_media`, ACLs only owner + maintenance, application roles/PUBLIC denied, no app memberships, and retention bounds `1..720` enforced.
- Hosted security regression recheck: **7/7 PASS**; hosted migration/security evidence in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` and `.local/evidence/sc-int-pre-01-hosted-migration-20261215.json` / `sc-int-pre-01-hosted-security-regression-20261215.json`.
- **No hosted maintenance login or `DATABASE_URL_MAINTENANCE` was created/configured.**

### 2.3 Final staged deployment and verification

- Final deployed commit: `5fee48c24429a33deccfd25f586da6aba70c3b06` on `origin/main` (preceding package commits `86e91b7`, `3a08ed5`, and app defect fixes `c4c1e24` bigint `byte_size` normalisation and `5fee48c` tenant-prefixed public media URLs).
- **Render API:** `https://bomi-gtxf.onrender.com` live/healthy; `GET /health` and `/health/ready` healthy; OpenAPI **246 paths** including the new media lifecycle routes; deployed commit `5fee48c` behaviourally verified. Render deployment ID was not independently retrieved (no Render API token; the `rndr-id` response header is a per-request ID).
- **Vercel web:** deployment `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` (`https://bomi-7w2txc13g-vincents-projects-634c172c.vercel.app`, alias `https://bomi-murex.vercel.app`) **READY** for `5fee48c`; public bundle marker scan clean.
- **Hosted media lifecycle verification: 13/13 PASS** — quarantine-only upload intent, caller-supplied status bypass rejection, pending managed record, unauthorized preview/approve denial, authorized preview, approval copy to public storage, public URL availability, withdraw/reject cleanup, non-destructive cleanup endpoint, audit events. Evidence: `.local/evidence/sc-int-pre-01-hosted-media-lifecycle-20261215.json`.
- **Hosted delivery verification: 7/7 PASS** — owner-approved synthetic fixture applied (1 locality coverage area + 7 active slots; collection capability remained false/0 points); positive delivery quote `201` with server-authoritative totals `500000 + 50000 = 550000`; out-of-coverage `409 delivery_unavailable`; invalid slot `409 slot_unavailable`; collection `409 collection_unavailable`; rejected attempts created no extra quotes/orders; orders remained `0`. Evidence: `.local/evidence/sc-int-pre-01-delivery-fixture-20261215.json`, `.local/evidence/sc-int-pre-01-hosted-delivery-20261215.json`.
- **Hosted responsive/reliability browser verification: 17/17 PASS** across 390/768/1280 px — no horizontal overflow; menu/bag/product detail/checkout usable; collection hidden/disabled; delivery coverage/slots shown; demo preview and genuine missing-slug not-found UI rendered (missing slug still returns HTTP 200; see `SC-DEF-001`). Evidence: `.local/evidence/sc-int-pre-01-hosted-browser-20261215.json`.
- **Hosted security regression: 7/7 PASS** — migration 0035 roles/ownership/ACLs/schema/retention intact; hosted API authentication and tenant isolation enforced (`401` unauthenticated, `403 tenant_not_authorised` cross-tenant). Evidence: `.local/evidence/sc-int-pre-01-hosted-security-regression-20261215.json`.
- Full hosted staging verification record: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`.

### 2.4 Final hosted staging data state (synthetic data preserved)

Baseline → final recorded counts: media `1 → 13` (1 existing approved external + 12 withdrawn synthetic), audit events `485 → 515`, quotes `0 → 2` open synthetic, quote lines `2`, orders `0`, order events `0`, fixture coverage areas `0 → 1`, active slots `0 → 7`, collection points `0`, product-media links `1`, credentials `1`, tenants `4` unchanged. Evidence: `.local/evidence/sc-int-pre-01-hosted-final-counts-20261215.json`.

The synthetic delivery fixture (1 locality coverage area + 7 active slots) and 2 open synthetic quotes remain in hosted staging. No synthetic records were removed and hosted fixtures were not altered during acceptance reconciliation.

---

## 3. Boundaries preserved

- Historical records and previously documented limitations remain in place; this record reconciles acceptance to the final deployed staging commit without erasing earlier local-review or pre-deployment evidence.
- Acceptance applies only to implemented and verified SC-INT-PRE-01 scope. It does not imply production readiness, full commerce activation, a completed hosted order/payment journey, or resolution of the separate HTTP 404 defect.
- Public media remediation and orphan-inventory tooling are accepted as **local implementation only**; broad hosted R2 inventory, copy, delete or legacy-media remediation was **not executed or authorised**.
- Supabase administrative role prerequisites, maintenance login creation and `DATABASE_URL_MAINTENANCE` connection identity/pooler compatibility remain separate owner-controlled operational decisions.
- No production deployment, payments, notifications, real customer orders/customer data or D Sams changes occurred. `DSams Oven & Table/` remained clean at `ef0f3a5`; `zList` untouched.
- No additional hosted mutations, fixture alterations, synthetic-record removal, maintenance credentials or provider activation were performed for this acceptance reconciliation.

---

## 4. Outstanding limitations and separately tracked defect (explicit, not waived)

| Ref | Limitation / defect | Status and boundary |
| --- | --- | --- |
| **SC-DEF-001** | **Missing-storefront HTTP 404 defect** — unknown/unpublished `/store/[slug]` renders the genuine “Storefront not found.” UI but returns HTTP 200 because the root `apps/web/src/app/loading.tsx` streaming boundary commits before route-level `notFound()`. | **OPEN — separately tracked** in `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`. Does not reopen SC-INT-PRE-01. Must be resolved (strict 404 for missing storefront, 200 for existing storefront, intact not-found UX, no loading/error/valid rendering regression, automated integration/E2E tests) before any production-ready declaration. No unrelated routing changes authorised. |
| **SC-INT-LIM-01** | Positive collection checkout with an active collection point not hosted-tested. | **OPEN**. Hosted synthetic storefront has collection capability disabled and 0 points; only the negative `409 collection_unavailable` path was hosted-verified. |
| **SC-INT-LIM-02** | Delivery-disabled negative scenario not hosted-tested. | **OPEN**. Hosted storefront delivery capability remained enabled; only out-of-coverage/slot/collection negatives were hosted-verified. |
| **SC-INT-LIM-03** | Hosted timeout/503 fault injection not performed. | **OPEN**. Local mock resilience (9/9) covers timeout/unavailable behaviour; no hosted fault injection was authorised or performed. |
| **SC-INT-LIM-04** | Maintenance login / `DATABASE_URL_MAINTENANCE` unconfigured and scheduled cross-tenant cleanup inactive. | **OPEN — owner-controlled**. Migration 0035 applied/verified; no maintenance login or env credential was created; scheduled cleanup degrades safely and remains inactive. |
| **SC-INT-LIM-05** | Broad R2 inventory and legacy-media remediation not performed. | **OPEN — owner-controlled**. Remediation/orphan-inventory tooling accepted as local implementation only; no hosted R2 access/mutation or legacy-object remediation was run. |
| **SC-INT-LIM-06** | Render deployment ID not independently retrieved. | **OPEN — evidence limitation**. No Render API token was available; `rndr-id` is a per-request ID. Deployed commit `5fee48c` was verified behaviourally via health/OpenAPI/media/delivery/browser checks. |
| **SC-INT-LIM-07** | Synthetic staging records remain in hosted staging. | **RETAINED**. Synthetic fixture (1 coverage area + 7 active slots), 2 open synthetic quotes, 2 quote lines and 12 withdrawn synthetic media remain; media count 13 and audit events 515. Do not remove synthetic records or alter hosted fixtures without separate authorisation. |
| **SC-INT-LIM-08** | Full hosted order/payment journey and other gated scope not verified. | **OPEN / OUT OF SCOPE**. Orders remained 0; no hosted order placement, payments, notifications, receipts, registered customer accounts or production launch were executed. Payments, notifications and full commerce activation remain separately gated; D Sams unchanged. |
| **SC-INT-LIM-09** | Hosted migration administration prerequisites and ledger. | **RETAINED / OWNER-CONTROLLED**. No BOMI hosted migration ledger table exists; repository migration register + hosted evidence are authoritative. Expected migration-admin memberships on 0035 maintenance roles remain; removal requires a separate owner decision/cleanup. |

No limitation above is waived or closed by this acceptance.

---

## 5. Hosted verification addendum

Final hosted staging migration/security and deployed application verification results are recorded in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` and `BOMI-MIGRATION-REGISTER-001.md`. Earlier addendum wording that application code remained undeployed described the historical pre-deployment stage and is superseded by the final deployed verification at `5fee48c24429a33deccfd25f586da6aba70c3b06`; the historical pre-deployment test results remain preserved in that report for audit history.

Acceptance of SC-INT-PRE-01 does not close `SC-DEF-001`, does not authorize any hosted fixture/credential cleanup, and does not convert this staging acceptance into production readiness or full commerce activation.
