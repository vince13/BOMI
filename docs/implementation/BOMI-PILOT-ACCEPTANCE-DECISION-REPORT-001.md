# BOMI pilot — acceptance decision report (post-recovery)

**Date:** 19 December 2026  
**Status:** `CONDITIONAL PARTIAL FREEZE` — **local verification complete**; **hosted browser UAT complete (5/5)**; **full pilot acceptance** pending owner sign-off

---

## 1. Decision summary

| Area | Verdict | Owner action |
|------|---------|--------------|
| Local G1 (isolation + pilot HTTP) | **ACCEPT** (post batch-1 Docker recovery) | None |
| Docker batch 1 evidence | **ACCEPT** (40 volumes, Tier B protected) | Optional batch 2 declined |
| Hosted API read-only script | **PASS** 9/9 (19 Dec, warm API) | None |
| Hosted browser UAT | **PASS** 5/5 (19 Dec) | Review screenshots + operator 3333 permission note |
| Render API 502 incident | **Explained** (free-tier cold start) | Optional plan/ping |
| SC-PAY | **Deferred** (unchanged) | No activation |
| **Full pilot freeze / final acceptance** | **NOT YET** | Owner review §4 open items |

---

## 2. Local verification (preserved — do not rerun)

| Check | Result | Evidence |
|-------|--------|----------|
| Core API isolation | **11/11** | `BOMI-PILOT-DOCKER-STORAGE-RECOVERY-REPORT-001.md` |
| INV-OPS pilot HTTP | **7/7** | Same |
| Jest | **444** passed | Recovery report |
| Typecheck | PASS | Recovery report |
| Server + web build | PASS | Recovery report |
| INV-OPS Playwright (local mock) | **2/2** | Commit `4b34bca` |

---

## 3. Hosted verification (19 Dec 2026)

| Layer | Result | Evidence |
|-------|--------|----------|
| API GET UAT | **9/9** | `node scripts/hosted/hosted-pilot-readonly-uat.mjs` |
| Browser UAT | **5/5** | `run-hosted-pilot-readonly-browser.mjs`; screenshots `frontend-screenshots/hosted-pilot-uat/` |
| Grant routing | `commerce_storefront_write_grantable: true` | buildCommit `1727e7f` |

**Routes exercised (read-only):** `/storefront`, `/storefront/{id}/preview`, `/storefront/{id}/payments`, `/store/[staging-smoke-mxnoso8g]`, `/orders`, operator `3333` storefront observe.

**Permission note:** Subject `3333…` shows **Commerce → Storefront** in nav on hosted tenant A (pilot data). **Cross-tenant** denial remains on API script (`403`). Owner should confirm whether `3333` is the intended “limited” persona or only API foreign-tenant checks define isolation for acceptance.

---

## 4. Deployment status

| Target | State |
|--------|--------|
| Render API | **Live** `1727e7f`; free-tier **cold start** can cause transient 502 |
| Vercel PWA | **murex**; session via `POST /api/session` |
| Baseline commits `f898a3b`–`1727e7f` | **Preserved** on remote; recovery/UAT docs in **local commit** (not pushed) |

---

## 5. Unresolved / open

| ID | Item | Severity |
|----|------|----------|
| DEF-PILOT-HOSTED-API-UNAVAILABLE | Recurring free-tier spin-down | Low when probed before UAT |
| PILOT-PERM-3333 | Operator 3333 has commerce nav on hosted tenant A | Owner clarify expected role matrix |
| SC-PAY | Controlled deferral | By design |

---

## 6. SC-PAY and exclusions (confirmed)

No provider activation, batch 2 Docker, Tier B deletion, hosted mutation, deploy, or push in this pass.

**Recommended owner next step:** Review screenshot pack + permission note; if satisfied, authorize **full pilot conditional acceptance** or request targeted permission seed change for operator 3333 only (out of scope unless approved).

**End of report.**