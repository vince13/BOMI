# Milestone 2 — WP1 Configuration readiness report

**Date:** 10 December 2026  
**Customer:** D Sams Oven & Table (first production tenant target)  
**Gate:** Work package 1 — owner readiness reconciliation  
**GO/NO-GO (WP1):** **CONDITIONAL GO** for engineering preparation only — **NO-GO** for live D Sams tenant creation until Gate B workbook complete.

---

## 1. Artefacts inspected

| Source | Finding |
|--------|---------|
| Gate B pack | `D-SAMS-GATE-B-BUSINESS-INFORMATION-COLLECTION-PACK-001.md`, workbook `.xlsx`, guide, submission protocol, handover |
| Gate A | **Passed** 5 Dec 2026 — `D-SAMS-GATE-A-OWNER-APPROVAL-001.md`; dispatch/return **not** enabled in policy |
| Governance | `D-SAMS-PILOT-GOVERNANCE-AND-CONFIGURATION-READINESS-001.md`, baseline acceptance, owner decision register |
| Engineering track | `BOMI-WORKSTREAM-F-GATE-DSAMS-ENGINEERING-TRACK-001.md` |
| Config template | `docs/pilot/d-sams-configuration-template.json` |
| Local assurance config | `docs/pilot/d-sams-configuration.local.json` → **assurance tenant only** |
| Apply / verify | `scripts/pilot/apply-d-sams-configuration.mjs`, `d-sams-verify-configuration.mjs`, `d-sams-readiness-check.mjs` |
| Launch spine | IMPL-018 accepted; hosted activation proven on **pilot** tenant |

---

## 2. Gate reconciliation

| Gate | Status | Milestone 2 impact |
|------|--------|-------------------|
| **Gate A** — operating policy | ✅ **PASSED** (owner recorded) | Permitted/prohibited activity register fixed; no dispatch unless policy amended |
| **Gate B** — business information workbook | ❌ **NOT PASSED** | **Blocks** 2.02–2.07 real data, staff, opening balances |
| **Gate C** — staging / R9 / infra verification | ❌ **OPEN** (`deferred-scope-register`) | Production uses current hosted stack; full GATE-STAGING not executed |
| **Gate F** — pilot go-live authorisation | ❌ **OPEN** (`GATE-DSAMS`) | Blocks declare unrestricted live ops even if WP4 technical checks pass |
| **IMPL-018 / M1** | ✅ **OWNER-ACCEPTED** | Tenant activation + PWA grants path **ready** |

---

## 3. Assurance vs D Sams (configuration)

| Item | Assurance (today) | D Sams production (required) |
|------|-------------------|------------------------------|
| `tenantId` | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | **New** UUID at 2.02 |
| Business `scopeId` | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab` | **New** UUID from activation |
| Config JSON | `d-sams-configuration.local.json` (matched 100% on verify) | Future **`d-sams-production.local.json`** (gitignored) with **new** ids |
| Master data | Synthetic pilot codes (FLR-001, BRD-LOAF, …) | Owner-supplied **actual** catalogue from Gate B |
| Staff / grants | Assurance admin JWT / seed users | Real Supabase invites + PWA templates |

**Verify run (10 Dec 2026):** `d-sams-verify-configuration.mjs` — all pilot keys **found** on assurance business (locations, items, products, menus, recipe line).

**Engineering readiness check:** `d-sams-readiness-check.mjs` — **PASS** (API health, customer test creds present, G-C4 12/12 + G-INDUSTRY 22/22 grants on assurance scope).

---

## 4. Operating model alignment (no invented data)

From governance baseline — **functions** defined; **assignments** require Gate B:

- One premises, **bakery + restaurant** as separate operational functions (departments, stock locations, transfers — owner to name).
- Remote Lagos owner: read + policy approvals; no `authority_limits` enforcement (unchanged).
- Prohibited in pilot policy unless Gate A amended: **dispatch/return**, POS, payments in BOMI, partial receipt automation, unapproved opening imports.

---

## 5. Outstanding owner information (summary)

Authoritative detail: **D-SAMS-OWNER-DECISION-REGISTER-001.md** (sections A–F). Highlights blocking **Gate B**:

| Area | Representative IDs | Status |
|------|---------------------|--------|
| Legal / org identity | C-01, C-02, C-04 | OWNER INFORMATION REQUIRED |
| Departments & stock locations | C-05, C-06 | OWNER INFORMATION REQUIRED |
| Staff, memberships, grants | C-07–C-11, A-02–A-15 | OWNER INFORMATION / DECISION REQUIRED |
| Suppliers, items, recipes, menus | D-* , B-08 | OWNER INFORMATION REQUIRED |
| Opening stock & finance balances | D-12+, finance section | OWNER INFORMATION + sign-off |
| F&B module activation scope | C-12 | OWNER DECISION REQUIRED |

**Count:** Majority of Gate B workbook sections remain **owner-supplied**; engineering **must not** default values.

---

## 6. Engineering assumptions — none authorised

The following will **not** be fabricated:

- Employee names, emails, or role combinations  
- SKU/product/recipe quantities or prices  
- Opening stock counts or ledger balances  
- Supplier legal details  
- Location addresses beyond what owner submits  

If Gate B submission is incomplete, Milestone 2 stops at **WP2 runbook** readiness.

---

## 7. WP1 deliverables completed

| Deliverable | Location |
|-------------|----------|
| Configuration readiness report | This document |
| Execution directive | `BOMI-MILESTONE-2-EXECUTION-DIRECTIVE-001.md` |
| Tenant provisioning runbook (prep) | `BOMI-MILESTONE-2-WP2-TENANT-PROVISIONING-RUNBOOK-001.md` |
| Consolidated M2 report (living) | `BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md` |
| Production config template | `docs/pilot/d-sams-production-configuration.template.json` |

---

## 8. Owner next actions (WP1 → WP3 boundary)

1. Complete **Gate B workbook** with real D Sams data (Ogbosi bakery/restaurant structure, staff list, catalogue, opening count plan).  
2. Copy template → `docs/pilot/d-sams-production.local.json` with **new** tenant/business UUIDs after 2.02.  
3. Confirm Gate B submission per `D-SAMS-GATE-B-SUBMISSION-AND-VALIDATION-PROTOCOL-001.md`.  
4. Explicitly confirm opening stock/finance approach before WP3 apply scripts run.