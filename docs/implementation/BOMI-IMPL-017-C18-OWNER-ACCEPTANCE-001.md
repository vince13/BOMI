# BOMI-IMPL-017 — C-18 Package Owner Acceptance 001

**Date:** 7 December 2026.  
**Decision:** **BOMI-IMPL-017 PACKAGE OWNER-ACCEPTED (C-18)** — formal project owner acceptance, subject to documented limitations and open platform residuals listed below.

This acceptance is **package closure for Stage 1 Reusable Business Onboarding Foundation**. It is **not** production-readiness certification, **not** D Sams pilot go-live, **not** `GATE-PROD`, and **not** closure of platform residuals.

---

## Record

| Field | Value |
| ----- | ----- |
| Package | **BOMI-IMPL-017** — Reusable Business Onboarding Foundation (Stage 1) |
| Closure criterion | **C-18** — package owner acceptance |
| Status | **OWNER-ACCEPTED** |
| Acceptance basis | Owner explicit acceptance directive (7 December 2026); final evidence `docs/implementation/BOMI-IMPL-017-FINAL-SCOPE-RECONCILIATION-001.md`, especially **§12.7** (Production browser tenant-wide create E2E) |
| Production PWA | https://bomi-murex.vercel.app (evidence deployment `dpl_3y1Gc6HMMKSra9QEkXGFTwG4cYow`, commit `4e87613`, verification ~22:33 GMT+1) |

## Owner acceptance statement

The owner has formally accepted **BOMI-IMPL-017** as a **package**, under **C-18**, subject to all limitations and open residuals in this record and in the reconciliation document. Historical WP evidence and prior acceptance rows are preserved unchanged.

## Acceptance evidence (summary — authoritative detail in reconciliation doc)

| Area | Reference | Outcome |
| ---- | --------- | ------- |
| WP01–WP04 | Individual owner-acceptance records (unchanged) | **OWNER-ACCEPTED** |
| P1-002 / P1-004 Production UI | `BOMI-IMPL-017-FINAL-SCOPE-RECONCILIATION-001.md` §12.6–§12.7 | Tenant-wide create enabled; body `{ "scopeType": "tenant" }` without `scopeId`; browser E2E **PASS** |
| Hosted API assurance A2–A7 | `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` (historical) | Retained in evidence chain |
| Session / credential lesson | Reconciliation §12.5–§12.6.5 | Expired static operator JWT; not an integration defect |

**Final browser verification (§12.7):** authorised operator sign-in → `/onboarding/new` → tenant-wide draft created → **HTTP 200** → draft **`25c54b1d-c986-4322-b2cd-1d66a02b9b94`** listed; prior test drafts retained.

## Documented limitations (not waived by C-18)

| ID | Limitation |
| -- | ---------- |
| **P1-001** | Manual HS256 JWT operator login; no Supabase Auth end-user UX in IMPL-017 scope |
| **P1-003** | Public `/(app)` shell may return **200** without login middleware; proxy/mutations still require session |
| **Playwright** | `Playwright does not support chromium on mac13` — onboarding PWA E2E not claimed on that runner |
| **R9** | **OPEN** — not closed by IMPL-017 |
| **RES-1–RES-8** | **OPEN** |
| **R2 / RES-2** | Metadata-only / platform residuals **OPEN** |
| **`authority_limits.enforcement`** | **`not_enforced`** — unchanged |
| **Prettier / repo hygiene** | Documented WP02–WP04 Prettier drift — not waived |

## Historical preservation

- **WP01** — `BOMI-IMPL-017-WP01.md` (**ACCEPTED BY PROJECT OWNER**)
- **WP02** — `BOMI-IMPL-017-WP02-OWNER-ACCEPTANCE-001.md`
- **WP03** — `BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md`
- **WP04** — `BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md`

Prior text, matrices, and verification artefacts in those files and in WP05 / hosted evidence documents are **not rewritten** by this record.

## Does not authorise

- **IMPL-018**, IMPL-019, IMPL-020, IMPL-021 (not registered)
- Production business go-live, D Sams deployment, or GATE certification
- Closure of **R9**, **RES-1–8**, **R2/RES-2**, or activation of **`authority_limits`**
- New implementation, commit, deploy, or infrastructure change by virtue of this acceptance alone

---

**STOP:** C-18 recorded. Await separate owner decisions for subsequent packages and platform gates.