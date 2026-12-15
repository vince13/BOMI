# BOMI Storefront Commerce — SC-INT-PRE-01 owner acceptance record 001

**Date:** 15 December 2026
**Package:** SC-INT-PRE-01 — Commerce Integration Readiness Remediation
**Decision authority:** BOMI owner mandate of 15 December 2026
**Acceptance scope:** **LOCAL IMPLEMENTATION ACCEPTANCE ONLY**
**Hosted status at acceptance:** Migration 0035 not yet applied to hosted staging; hosted staging verification separately authorised and tracked in the hosted verification addendum/report. This local acceptance does not claim hosted readiness, hosted verification or production readiness.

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
| Public media remediation and orphan-inventory tooling | **ACCEPTED as local implementation** | 15 December 2026 |

## 2. Accepted local evidence

- Local implementation remediation: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-IMPLEMENTATION-001.md`.
- Final migration security design/review: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md`.
- Owner follow-up/fixture and external-media constraints: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-FOLLOWUP-001.md`.
- Legacy public-media remediation runbook and orphan inventory: `BOMI-STOREFRONT-COMMERCE-LEGACY-MEDIA-REMEDIATION-001.md`.
- Migration 0035: `database/migrations/0035_storefront_media_quarantine_cleanup.sql` — dedicated NOLOGIN roles, explicit ACL reconciliation, temporary schema `CREATE` revoked after ownership transfer, retention-enforcing functions and owner-only `SELECT, UPDATE` table privileges.
- Disposable PostgreSQL verification: `pnpm test:storefront-disposable` — **110/110 script checks passed**, embedded Jest **4 suites / 25 tests passed**.
- Local regression: `pnpm test` **76 passed suites, 12 skipped; 340 passed tests, 53 skipped; 393 total**; storefront Playwright demo **4/4**, public resilience **9/9**, workspace docs **2/2**; `pnpm typecheck`, `pnpm build`, ESLint, Prettier and `git diff --check` passed.

## 3. Boundaries preserved

- Historical records and previously documented limitations remain in place; this record adds acceptance without rewriting earlier delivery or limitation history.
- Public media remediation and orphan-inventory tooling are accepted as **local implementation only**; hosted R2 inventory, copy, delete or remediation was not executed or authorised by this acceptance.
- Migration 0035 hosted staging application and controlled staging verification require separate owner-authorised execution with preflight/postflight evidence.
- Supabase administrative role prerequisites, maintenance login creation and `DATABASE_URL_MAINTENANCE` connection identity/pooler compatibility remain separate owner-controlled operational decisions.
- Production launch, payments, notifications, real customer commerce and D Sams changes remain outside this acceptance.

## 4. Hosted verification addendum

Hosted staging migration/verification results, where separately executed under the owner mandate, are recorded in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` and the migration register. On 15 December 2026 migration 0035 was applied transactionally to hosted staging after backup/preflight and passed hosted role/ownership/ACL/schema/retention verification. Hosted application code remains the prior deployment (SC-INT-PRE-01 code not deployed under this mandate); hosted staging tests therefore exposed known pre-deployment behavior (public-bucket upload intent, missing quarantine preview/reject/withdraw/cleanup routes, collection overpromise and mobile overflow) as recorded in the hosted verification report. Hosted verification does not retroactively alter this local acceptance date, and hosted readiness/production readiness is not claimed.
