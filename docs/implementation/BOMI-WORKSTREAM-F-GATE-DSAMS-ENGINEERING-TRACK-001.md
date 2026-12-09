# Workstream F — GATE-DSAMS engineering track (Stage 2)

**Date:** 9 December 2026  
**Purpose:** Executable engineering support for **D Sams Oven & Table** pilot configuration on the **reusable** F&B platform — without hardcoding client names in application code, without new permission codes, and without overriding Gate A/B/C/F owner decisions documented in `D-SAMS-*` governance set.

## Platform prerequisites — satisfied (engineering)

| Prerequisite | Evidence |
| ------------ | -------- |
| Operational PWA + F&B section | `BOMI-P11-FB-OPS-UI-COMPLETION-REPORT-001.md` |
| Production customer regression | **25 passed**, 1 skipped — `test:e2e:workstream-c-production` |
| Finance/procurement/inventory pilot writes | **G-C4** 12/12 |
| F&B + industry reads/writes (assurance tenant) | **G-INDUSTRY** 18/18 + read smoke 5/5 |
| Customer auth on production | Workstream C PKG-01 |

## Owner gates — not closed by this track

| Gate | Status | Reference |
| ---- | ------ | --------- |
| Gate A — operating model & restrictions | Owner decision | `D-SAMS-GATE-A-*` |
| Gate B — business information workbook | Owner submission | `D-SAMS-GATE-B-*` |
| Gate C — staging / infra / R9 verification | Open | `deferred-scope-register.md` §3 |
| Gate F — pilot go-live authorisation | Open | `GATE-DSAMS` in deferred register |

Stage 1 governance (`D-SAMS-PILOT-GOVERNANCE-AND-CONFIGURATION-READINESS-001.md`) remains valid: **technical permission ≠ business approval**; pilot restrictions (no POS, no payment POST, no count route, etc.) stay in force until separate packages.

## Engineering artefacts (this track)

1. **`docs/pilot/d-sams-configuration-template.json`** — fill with owner-supplied names, SKUs, locations (no secrets).
2. **`scripts/pilot/apply-d-sams-configuration.mjs`** — applies template via **existing** IMPL-015 F&B + business-control APIs (Bearer JWT + tenant).
3. **`scripts/pilot/d-sams-readiness-check.mjs`** — checks G-C4/G-INDUSTRY postflight, API health, env vars for production E2E.

## Recommended owner sequence

1. Approve Gate A operating model (existing docs).
2. Complete Gate B workbook with real Ogbosi structure (bakery vs restaurant as **locations** or **branches**, not code forks).
3. Run `d-sams-readiness-check.mjs` on operator workstation with `.env.local`.
4. Copy template → `d-sams-configuration.local.json` (gitignored); fill values; run `apply-d-sams-configuration.mjs` against **staging or dedicated pilot tenant** — not production until Gate F.
5. Parallel operation + manual controls per governance §4 until optional gap closures (G-DISPATCH, G-COUNT, etc.) are separately authorised.

## Acceptance (engineering only)

Recommend owner acknowledgment that **engineering prerequisites for a controlled synthetic pilot** are met on the current Vercel/Render stack; **GATE-DSAMS** itself stays open until Gates A/B/C/F complete.