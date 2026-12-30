# BOMI Multi-Business Tranche 3.2 — Acceptance Report

**Date:** 30 December 2026  
**Repository:** BOMI monorepo  
**Hosted / commit / push:** Not authorised  

---

## 1. Executive summary

Tranche 3.2 closes **material backend gaps** for Finance operational reads/mutations (via existing permission + operating GUC), **Evidence API enforcement**, **industry list filtering** (hospitality operational path), and **dedicated group reporting drill-down** tests. Integrated disposable API verification is **36/36 passing** (`pnpm test:multi-business-tranche3`).

**Playwright PWA:** `pnpm test:multi-business-pwa` (use `PLAYWRIGHT_CHROME=chrome` when bundled Chromium is unavailable) — **2/2 passed** (desktop switch + inventory header scoping, mobile switcher). Specs: `apps/web/tests/multi-business-pwa.spec.ts`, `playwright.multi-business.config.ts`.

**Owner decision (31 Dec 2026):** **Accepted for defined local/disposable scope** — not a declaration that Multi-Business Enablement is complete. Hosted staging and **0092/0093/0094** remain **unapplied** until read-only ledger review and a separate approval decision.

---

## 2. Work-package results

| WP | Title | Status | Evidence |
|----|--------|--------|----------|
| WP01 | Finance operating-business | **Verified (implemented paths)** | Lists via `readOperatingBusinessIdForLists`; mutations via `requirePermission` + `assertScopeWithinOperatingBusiness`; `multi-business-tranche32-http-database.spec.ts` |
| WP02 | Evidence & attachments | **Verified (API layer)** | `evidence-access.ts`; list/detail/links/annotations; download via existing `evidence.read` in R2 service |
| WP03 | Industry & commerce | **Partial** | Hospitality **operational lists** verified (`/operational/hosp/rooms`); commerce orders **not** on operational-read router — tenant/storefront boundary **documented**; D Sams untouched |
| WP04 | Group reporting drill-down | **Verified** | New tests: group aggregate per finance.read; operational-summary allow/deny across operating businesses |
| WP05 | Playwright PWA | **Verified (2/2)** | Mock BFF + real Next session/switcher; inventory SSR sends `x-operating-business-id` |
| WP06 | Notification worker | **Documented deferral** | See §6 |
| WP07 | Migration reconciliation | **Complete (read-only analysis)** | See §7 |
| WP08 | Module matrix | **Updated** | `BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md` |
| WP09 | Integrated disposable | **36/36 API** | Tranche 2 + 3 + 3.1 + 3.2 |

---

## 3. WP01 — Finance

**Enforcement model (unchanged, now tested):**

- **Lists:** `GET /api/v1/operational/finance/*` generated routes + operating GUC subtree filter.
- **Mutations:** `POST /api/v1/business-control/finance/*` — `requirePermission` at body scope + operating-business assert for non-tenant scopes.
- **Reporting drill-down:** `GET /api/v1/operational/reporting/operational-summary` — `requireReportingScope` includes `assertScopeWithinOperatingBusiness`.

**Not implemented / not claimed:** petty cash, payment vouchers beyond `finance.record_payment`, journal approval workflows beyond existing post path, hosted-only finance modules.

**Tests:** same-business list; cross-business mutation 403; same-business payment 201; cross-tenant 403.

---

## 4. WP02 — Evidence

**Changes:** `apps/server/src/modules/evidence/application/evidence-access.ts`

- List: operating subtree + `evidence.read` EXISTS per row.
- Detail / form-links / annotations: `assertEvidenceObjectReadable` before data access.
- Download: already required `evidence.read` (unchanged).

**Tests:** list filtering; direct GET sibling business 403 under operating context.

---

## 5. WP03 — Industry & commerce

| Area | Status |
|------|--------|
| Hospitality reads | **Verified** — `/api/v1/operational/hosp/rooms` |
| Construction reads | **Same pattern** as hospitality on operational-read (no new seed in 3.2) |
| Commerce BFF / storefront | **Tenant-scoped**; `commerce_storefronts.business_id` exists in schema; no business operating GUC on notification worker |
| Independent storefronts | Out of repo scope (D Sams not modified) |

---

## 6. WP06 — Notification worker decision

| Notification source | Scope | Business derivable? |
|--------------------|--------|-------------------|
| `commerce_notifications` → `commerce_orders` → `commerce_storefronts` | **Tenant + storefront** | **Yes in schema** (`commerce_storefronts.business_id`) but **not exposed** in `notification_get_context` return columns |
| Worker runtime | **Tenant-scoped** `bomi_notification_worker` role | No `operatingBusinessId` today |

**Decision:** Keep **tenant-scoped** worker behaviour for Tranche 3.2. **Prerequisite for business-scoped notifications:** extend `notification_get_context` (or worker) to resolve `business_id` from storefront join; enqueue/propagate `operatingBusinessId` + `actorUserAccountId` only from that **trusted** join — **not** from notification JSON payload alone.

---

## 7. WP07 — Migration & security reconciliation

| Item | Finding |
|------|---------|
| `0021` / `0023` | **Historical migration files** corrected in-repo for **disposable replay** (Model A initiate path, starter self-grant, `enforce_grant_administration` hook restoration after `0023`) |
| Hosted ledger | **Not read in this tranche** — owner must compare applied checksums vs repo |
| `0092` / `0093` | **Not applied** (authorised boundary) — operating context + activation tables |
| Forward fix | **`0094_model_a_activation_grant_reconciliation.sql`** — idempotent function updates for hosted that already applied older `0021`/`0023` |
| Starter grants | GUC `bomi.model_a_starter_grants` + `model_a_starter_self_grant_allowed` — **read-only** catalogue codes during activation window; cannot widen to `access.manage_grants` |
| Audit | `record_business_activation_audit` unchanged; owner-confirm idempotent |

**Release manifest (hosted, owner-approved only):** `0094` → `0092` → `0093` (verify register), then app deploy with operating-context headers.

---

## 8. Test evidence (separate counts)

| Layer | Command | Result (30 Dec 2026) |
|-------|---------|----------------------|
| Disposable DB + API | `pnpm test:multi-business-tranche3` | **36/36 pass** |
| Unit | — | No new unit-only suite |
| Worker | Included in tranche 3.1 outbox spec | Pass |
| Browser PWA | `PLAYWRIGHT_CHROME=chrome pnpm test:multi-business-pwa` | **2/2 pass** |

---

## 9. Security review (Tranche 3.2 delta)

| Item | Verdict |
|------|---------|
| 0092/0093 | Unchanged vs [Tranche 2 report](./BOMI-MULTI-BUSINESS-TRANCHE-2-ACCEPTANCE-REPORT-001.md) — **not applied** on hosted |
| 0021/0023 in repo | Corrected for **disposable replay**; hosted may differ — compare ledger |
| **0094** | Idempotent `CREATE OR REPLACE` for Model A grant helpers; included in disposable schema bundle after 0093 |
| Starter self-grant | Still bounded by `model_a_starter_self_grant_allowed` + read-only `bomi.model_a_starter_grants` GUC |
| Evidence API | No bypass of `evidence.read`; list uses operating subtree + grant EXISTS |

No new **critical** cross-tenant defect identified in paths covered by 36 disposable + 2 PWA tests.

---

## 10. Owner acceptance record

**Status:** **Scoped acceptance** — local implementation and verification for capabilities demonstrated in this report.

**Test evidence (kept separate — not combined):**

| Layer | Result |
|-------|--------|
| Disposable DB + API | **36/36** (`pnpm test:multi-business-tranche3`) |
| Browser PWA | **2/2** (`PLAYWRIGHT_CHROME=chrome pnpm test:multi-business-pwa`) |

**Owner qualifications:**

1. **PWA — partial only.** Cookies, switcher, and operating-business header are proven in the tested scenario; scenarios 7–10 (single-business user, direct URL, refresh, revoked context) remain for Tranche 3.3.
2. **Commerce — architectural boundary, not full operational business scope.** Tenant/storefront-scoped behaviour is documented; operational-read commerce routes do not exist.
3. **0094 — forward correction only.** Proposed `0094` → `0092` → `0093` sequence is **not** approval; ops must compare hosted migration ledger to repo (including whether `0021`/`0023` are historical vs divergent) before any hosted apply.

**Programme position:** Tranches 1–3.2 accepted or scoped-accepted for stated deliverables; **hosted staging readiness** and **full programme closure** remain pending.

**Next coordinated work (owner direction):**

- Hosted migration ledger review: **[BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md](./BOMI-MULTI-BUSINESS-HOSTED-MIGRATION-LEDGER-REVIEW-001.md)** (read-only, 31 Dec 2026).
- MB-WP05 release readiness: **[BOMI-MULTI-BUSINESS-MB-WP05-RELEASE-READINESS-001.md](./BOMI-MULTI-BUSINESS-MB-WP05-RELEASE-READINESS-001.md)** (investigation only; **CONDITIONAL GO**).
- MB-WP06 staging package: **[BOMI-MULTI-BUSINESS-MB-WP06-STAGING-RELEASE-PREPARATION-001.md](./BOMI-MULTI-BUSINESS-MB-WP06-STAGING-RELEASE-PREPARATION-001.md)** (runbook prepared; **no hosted execution**).
- MB-WP06A decision package: **[BOMI-MULTI-BUSINESS-MB-WP06A-OWNER-DECISION-PACKAGE-001.md](./BOMI-MULTI-BUSINESS-MB-WP06A-OWNER-DECISION-PACKAGE-001.md)** (Gates A/B recorded; RC SHA pending commit).
- **Tranche 3.3** — PWA scenarios 7–10; Finance journal posting and exports with isolation tests; commerce operational-read / business-boundary decision; notification worker prerequisite and implementation decision.

---

## 11. Remaining deferred capabilities

| Capability | Impact |
|------------|--------|
| Commerce operational-read routes | Module completeness only |
| Notification business GUC | Commerce worker isolation |
| Construction/construction mutations default GUC | Industry pilot |
| Finance posting approvals beyond existing | Feature scope |
| Full PWA acceptance (scenarios 7–10) | Programme closure |
| Hosted 0092/0093/0094 | Release readiness — ledger review first |