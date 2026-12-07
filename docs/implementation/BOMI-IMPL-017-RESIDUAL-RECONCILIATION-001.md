# BOMI-IMPL-017 — Residual Reconciliation 001 (Package Closure)

**Date:** 7 December 2026. **Purpose:** Classify residuals for IMPL-017 package closure without waiving or closing platform items.

---

## 1. Classification key

| Label | Meaning for IMPL-017 package |
| ----- | ---------------------------- |
| **PKG-BLOCKER** | Must be resolved or explicitly accepted with owner decision before **package** acceptance |
| **PKG-TRACKED** | Documented limitation; package may close with outstanding platform debt |
| **PLATFORM** | Not IMPL-017-specific; remains in deferred/residual registers |

---

## 2. Residual table

| Item | Status | IMPL-017 class | Justification |
| ---- | ------ | -------------- | ------------- |
| **R9** (incl. hospitality_reference / TEMP / pooler) | **OPEN** | **PLATFORM** | Bounded platform residual; IMPL-014 WP01 partial; onboarding migrations do not close R9. Not waivable via IMPL-017. |
| **RES-1** – **RES-8** (inherited IMPL session/evidence/stock/AI/construction boundaries) | **OPEN** | **PLATFORM** | Pre-date onboarding; unchanged by IMPL-017. |
| **R2 / RES-2** (evidence bytes / R2) | **OPEN** | **PLATFORM** + **PKG-TRACKED** | Onboarding sources reference `evidence_object_id` only; no R2 proof in scope. Package closure must not claim evidence retention. |
| **`authority_limits.enforcement = not_enforced`** | **OPEN** | **PLATFORM** | Stage 1 explicit; onboarding does not activate authority limits. |
| **Repo-wide `pnpm format:check` FAIL (~60 files)** | **OPEN** | **PKG-TRACKED** | Documented; not waived. Does not weaken onboarding security; owner may accept package with formatting debt or require separate hygiene task. |
| **Proposed `0015`/`015` not on shared/live DB** | **Outstanding** | **PKG-BLOCKER** | WP01–WP04 accepted on disposable/mock evidence; package closure criteria include migration authorisation + staging apply + rehearsal evidence. |
| **Hosted/staging onboarding assurance** | **Outstanding** | **PKG-BLOCKER** | No live Nest+PG+PWA stack proof (`BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`). |
| **Swagger request-body parity** | **Not claimed** | **PKG-TRACKED** | WP04 accepted Zod enforcement + wiring; not a package blocker if owner agrees. |
| **Tenant-scope reviewer policy (WP01 §13)** | **Partially addressed by `0016`** | **PKG-TRACKED** | Owner decision on final permission mapping still noted in WP01; `0016` enforces grants. |

---

## 3. IMPL-017 package closure blockers (current)

1. **Migration independent review accepted** — `BOMI-IMPL-017-MIGRATION-INDEPENDENT-REVIEW-001.md` (this pass: PASS WITH CONDITIONS).
2. **Owner authorisation** for staging migration apply (`0015`–`016`).
3. **Staging migration execution evidence** + post-checks.
4. **Hosted/staging assurance evidence** per assurance plan.
5. **Explicit package-level owner acceptance** (separate from WP01–WP04).

**Not blockers for documenting closure readiness:** R9, RES-1–8, authority_limits (remain PLATFORM open).

---

## 4. No silent waiver

This document does **not** close, downgrade, or waive any residual. Register updates for package acceptance occur only after owner records package acceptance with evidence.