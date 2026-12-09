# BOMI — Workstream C closure report

**Date:** 9 December 2026  
**Repository baseline (`origin/main`):** `9a2c0f4c2d0ec5b8b5e3de9b0d83693a749eaed4` (G-C4 verifier)  
**Local implementation delta:** uncommitted working tree (C-PKG-06, BL-05/08, proxy, tests, docs) — **not** on `origin/main` until owner-approved commit/push.

---

## Recommendation

**Workstream C: NOT CLOSED**

Mandatory implementation for C-PKG-06, BL-05, and BL-08 is **complete and verified locally**. Production gates **G-C4** (hosted grants + live write smoke) and **G-C5** (PWA/API deploy + production E2E) are **not passed**. Workstream D must not start until this report’s entry conditions are met.

---

## 1. Deliverables disposition

| Deliverable | Final disposition |
| ----------- | ----------------- |
| C-PKG-01 customer identity / session | **Implemented and production-verified** (prior acceptance) |
| C-PKG-02 entity pickers | **Implemented; locally accepted — awaiting G-C5 production deploy** |
| C-PKG-03 workflow operator UX | **Implemented; locally accepted — awaiting G-C5** |
| C-PKG-04 / C-UX-4 finance/procurement writes | **Implemented; disposable DB 5/5 PASS — awaiting G-C4 production grants** |
| C-PKG-05 evidence library + download | **Implemented; locally accepted — awaiting G-C5 + prod R2 re-check** |
| C-PKG-06 reporting + reconciliation | **Implemented; disposable + mock E2E PASS — awaiting deploy + reporting.read in prod** |
| G-C4 hosted grants | **Blocked — owner approval** (`BOMI-WORKSTREAM-C-FINAL-OWNER-APPROVAL-REQUEST-001.md` §1) |
| G-C5 consolidated deploy | **Blocked — owner approval** (§2) |

---

## 2. Packages and residuals

| ID | Status | Evidence |
| -- | ------ | -------- |
| **BL-05** entity `?q=` search | **Closed (local)** | `operational-list-query.ts`, `operational-read.controller.ts`, `RemoteEntityPicker`, `operational-list-search-http-database.spec.ts` PASS; proxy forwards query string |
| **BL-08** workflow `SearchPick` / `WorkflowTaskActionForm` | **Closed (local)** | Prior C-PKG-03 + `SearchPick.tsx`; mock operational tests unchanged |
| **BL-09** finance/procurement UX review | **Partial** | Remote search on journal + procurement order lines; `form-error`/`form-success` testids; duplicate submit guards via loading state — no full visual redesign |
| **RES-1–8, R9, P1-001, P1-003** | **Open** | Not Workstream C scope; not silently closed |
| **authority_limits.enforcement** | **not_enforced** | Preserved |

---

## 3. C-PKG-06 summary

See `BOMI-WORKSTREAM-C-PKG-06-IMPLEMENTATION-REPORT-001.md`. Read-only reporting APIs and PWA surfaces delivered; tenant isolation enforced via session + `reporting.read` and per-metric permission checks.

---

## 4. Production deployment SHA

| Environment | SHA | Notes |
| ----------- | --- | ----- |
| `origin/main` | `9a2c0f4` | Does not include C-PKG-06 |
| Vercel production | **Not captured this session** | Owner to record at G-C5 |
| Render API | **Not captured this session** | Confirm compatibility before PWA cutover |

---

## 5. Production E2E

| Domain | Executed this session | Result |
| ------ | --------------------- | ------ |
| Reporting / reconciliation | Mock Playwright only | **2/2 PASS** |
| Finance/procurement write | Mock Playwright | **2/2 PASS** |
| Customer auth / evidence / onboarding / operational | **Not re-run against production** | Prior records stand; G-C5 requires rerun |

---

## 6. OpenAPI / Zod parity

- Reporting endpoints use `ZodValidationPipe` + Swagger `@ApiOkResponse` on controller methods.
- No contract package change required (response shapes are controller-documented JSON).

---

## 7. Tenant / business isolation

- C-PKG-06: reconciliation **403** for unauthorised `scopeId` — `c-pkg-06-reporting-http-database.spec.ts`.
- C-UX-04: cross-actor denial — existing suite **5/5 PASS**.
- BL-05: search scoped to tenant session via authorised runner — integration spec PASS.

---

## 8. Tests executed (this mandate continuation)

```
pnpm test:c-pkg-06-disposable     → 9/9 PASS
pnpm test:g-c4-postflight         → 4/4 PASS
pnpm typecheck                    → PASS
pnpm --filter @bomi/web build     → PASS
PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:reporting → 2/2 PASS
PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:domain-write → 2/2 PASS
```

---

## 9. Owner approvals required (consolidated)

Single document: **`BOMI-WORKSTREAM-C-FINAL-OWNER-APPROVAL-REQUEST-001.md`** (G-C4 SQL/grants, G-C5 commit/push/deploy, optional `reporting.read` grant).

---

## 10. Deferred items (not C blockers)

- Workstream D **P11-FB-OPS-UI** — explicitly deferred until C closure.
- R2 lifecycle residuals **RES-2** — Workstream B; production bytes previously verified; not re-run here.
- Staging OTEL, outbox worker hosted SQL — programme residuals.

---

## 11. Remaining blockers

1. **G-C4** production grant execution + 12-code postflight + live write smoke.
2. **G-C5** push/deploy + production regression suite.
3. **Commit** local C-PKG-06 delta to `main` (owner authorisation).
4. **reporting.read** at assurance business (if production dashboards required).

---

## 12. Workstream D entry condition

| Criterion | Met? |
| --------- | ---- |
| Mandatory C implementation complete | **Yes** (local) |
| C-PKG-06 delivered | **Yes** (local) |
| BL-05 / BL-08 closed or deferred | **Closed locally** |
| G-C4 / G-C5 passed | **No** |
| Production E2E | **No** |
| Registers reconciled | **This report + register updates** |

---

## Evidence index

- `BOMI-WORKSTREAM-C-PKG-06-IMPLEMENTATION-REPORT-001.md`
- `BOMI-WORKSTREAM-C-FINAL-OWNER-APPROVAL-REQUEST-001.md`
- `BOMI-G-C4-OWNER-EXECUTION-REQUEST-001.md`
- `BOMI-G-C5-DEPLOYMENT-PACKAGE-C-PKG-02-03-05-001.md`
- `BOMI-WORKSTREAM-C-UX-04-COMPLETION-REPORT-001.md`
- `BOMI-WORKSTREAM-C-PKG-05-IMPLEMENTATION-REPORT-001.md`