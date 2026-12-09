# BOMI — Workstream D mandatory industry ops shell — closure report

**Date:** 9 December 2026  
**Recommendation:** **CLOSE** Workstream D **mandatory shell** (reusable F&B + hospitality Release 1 + construction C1–C3 ops HTTP/PWA) — subject to **G-INDUSTRY** hosted grants for pilot write paths and documented programme residuals (R9, RES-1–8, `authority_limits`, deferred H2–H10 / P11 advanced / P10-C4–C12).

---

## Scope closed (mandatory shell)

| Deliverable | Evidence |
| ----------- | -------- |
| **P11-FB-OPS-UI** | `BOMI-P11-FB-OPS-UI-COMPLETION-REPORT-001.md`; production F&B journeys |
| **P09-HOSP-EXT Tranche 1** | `BOMI-P09-HOSP-EXT-COMPLETION-REPORT-001.md`; `test:e2e:hosp-ops` 2/2 |
| **P10 Construction ops Tranche 1 (C1–C3)** | `BOMI-P10-CONSTRUCTION-OPS-UI-TRANCHE-1-COMPLETION-REPORT-001.md`; `test:e2e:cons-ops` 1/1 |
| **Production customer regression** | `test:e2e:workstream-c-production` — **25 passed**, 1 skipped (unprovisioned account), ~2.8m — 9 Dec 2026 |

---

## Gate: G-INDUSTRY (pilot writes) — **PASSED** (9 Dec 2026)

| Step | Result |
| ---- | ------ |
| `hosted-operational-grants-industry.mjs` | `hosted_industry_grants_ok` — **18/18** at assurance business (idempotent re-run) |
| `pnpm test:g-industry-postflight` | **3/3** |
| `g-industry-production-postflight.mjs` | `g_industry_postflight_ok` — SQL + API effective-permissions **18/18** |
| `industry-production-read-smoke.mjs` | **5/5** GET `200` (fb, hosp, cons list routes) |

G-C4 (12 finance/procurement/inventory codes) remains a **separate** contract — unchanged.

---

## Explicitly not closed (remain open)

- **P09** H2–H10, **P11** POS/pricing/lot trace/§§24–26, **P10** C4–C12 (BOQ, site diary, QA/HSE, contracts, etc.).
- **D Sams** deployment gate (Workstream F) — client configuration, not reusable module code.
- **R9**, **RES-1–8**, **`authority_limits.enforcement = not_enforced`**.

---

## Roadmap pointer after this closure

Per `BOMI-COMPLETION-ROADMAP-001.md` and owner priority:

1. **G-INDUSTRY** execution on hosted assurance tenant (if not already done).
2. **GATE-DSAMS** / Workstream F when owner authorises pilot configuration.
3. **STEP-12** next slice (**P10-C4** BOQ/budgets) — requires owner-approved scope doc + **new migration** (not started).
4. **STEP-13** AI runtime — separate workstream E.

---

## Acceptance recommendation

Recommend owner acceptance of **Workstream D mandatory shell** as complete for programme tracking, without reopening Workstream C and without implying production-readiness certification or STEP-12 C4+ delivery.