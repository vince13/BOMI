# D Sams — Gate B owner intake checklist (Milestone 2 / step 2.01)

**Purpose:** Single-page map from **Milestone 2** to the Gate B workbook — no invented values.

**Workbook:** `D-SAMS-GATE-B-BUSINESS-INFORMATION-COLLECTION-WORKBOOK-001.xlsx`  
**Guide:** `D-SAMS-GATE-B-WORKBOOK-GUIDE-001.md`  
**Validation:** `D-SAMS-GATE-B-SUBMISSION-AND-VALIDATION-PROTOCOL-001.md`  
**Register:** `D-SAMS-OWNER-DECISION-REGISTER-001.md` (74 outstanding items traced in workbook Submission Tracker)

---

## Before you submit

| # | Action |
|---|--------|
| 1 | Complete worksheets 2–9 with **actual** D Sams data only (blank = not supplied). |
| 2 | Resolve or defer each row on **Owner Decisions** and **Submission Tracker**. |
| 3 | Physical **opening stock count** + finance opening balances: owner + independent checker sign-off. |
| 4 | Staff list: legal names, roles, emails for invite (no placeholders in production). |
| 5 | Bakery/restaurant: departments, inventory locations, SKUs, recipes, menus per governance (no dispatch/return unless Gate A amended). |

---

## Worksheet → Milestone 2 step

| Workbook sheet | Feeds tracker step |
|----------------|-------------------|
| Business Identity | 2.02–2.03 (tenant legal name, scope) |
| Workforce & Access | 2.06 (invites, grants, SoD) |
| Procurement & Suppliers | 2.04 / WP3 master data |
| Inventory & Opening Stock | 2.07 |
| Bakery Operations | 2.04–2.05 |
| Restaurant Operations | 2.04–2.05 |
| Finance & Reconciliation | 2.07 |
| Evidence & Records | 3.01 / WP4 evidence checks |
| Gate B Readiness | Engineering `GATE_B_VALIDATED=1` gate |

---

## After validation (engineering)

1. Owner notifies: Gate B **VALIDATED** (not merely RECEIVED).  
2. Engineering generates **new** `tenantId` (document in consolidated report).  
3. Copy `docs/pilot/d-sams-production-configuration.template.json` → `d-sams-production.local.json` (gitignored); paste Gate B–derived master data + new UUIDs after activation.  
4. Run preflight (from repo root, `.env.local` present):

```bash
pnpm m2:orchestrator-dry-run    # exit 0 — lists gaps; ok_for_execute must stay false until ready
pnpm m2:gate-b-preflight        # exit 1 until JSON + GATE_B_VALIDATED=1 — expected before Gate B done
GATE_B_VALIDATED=1 pnpm m2:gate-b-preflight   # must exit 0 before WP3 --execute
```

Then orchestrator per `BOMI-MILESTONE-2-WP2-TENANT-PROVISIONING-RUNBOOK-001.md`. See **Local verification status** in `BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md`.

**Do not** reuse assurance config `d-sams-configuration.local.json` tenant/business IDs for production.