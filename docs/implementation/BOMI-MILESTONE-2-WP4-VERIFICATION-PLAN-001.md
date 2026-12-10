# Milestone 2 — WP4 Production verification plan

**Prerequisite:** WP3 complete (D Sams tenant, activation, master data, staff invites started).  
**Test data:** Label all WP4 transactions as **TEST-** or owner-approved pilot markers; distinguish from live business.

---

## 1. Tenant isolation

| # | Check | Tool |
|---|--------|------|
| 1.1 | Assurance JWT + D Sams `x-tenant-id` → 403/404 | `hosted-d-sams-tenant-isolation.mjs` |
| 1.2 | D Sams operator sees only D Sams business | same |
| 1.3 | Assurance catalogue excludes D Sams business id | same |
| 1.4 | Pilot tenant unchanged | spot-check reconcile script |

Env: `HOSTED_DSAMS_TENANT`, `HOSTED_DSAMS_BUSINESS_ID`, `HOSTED_DSAMS_OPERATOR_SUBJECT`.

---

## 2. Authentication and access

| # | Check |
|---|--------|
| 2.1 | Real admin customer login (Supabase) + tenant picker |
| 2.2 | Staff invite → membership → PWA access |
| 2.3 | Role template apply + effective permissions preview |
| 2.4 | Grant revoke removes capability (HTTP 403 on protected route) |

---

## 3. Bakery / restaurant operations (Gate A scope)

| # | Flow | Permissions (typical) |
|---|------|------------------------|
| 3.1 | Recipe / catalogue read | `food_and_beverage.read` |
| 3.2 | Production record + inventory move | `manage_production`, `inventory.move` |
| 3.3 | Waste + adjustment | `record_waste`, `inventory.adjust` |
| 3.4 | Service order + lines + settlement | `record_service`, `finance.post` (manual amount) |
| 3.5 | **No** dispatch/return unless Gate A amended | must fail or be unavailable |

---

## 4. Procurement / inventory / finance (pilot scope)

| # | Flow |
|---|------|
| 4.1 | Supplier → requisition → order → receive (full qty) |
| 4.2 | Invoice record (no payment POST in BOMI) |
| 4.3 | Inventory transfer bakery ↔ restaurant per Gate B boundaries |
| 4.4 | Opening balances reconcile to Gate B count |

---

## 5. Evidence

| # | Check |
|---|--------|
| 5.1 | Metadata capture / list / download intent (platform limits documented) |
| 5.2 | No claim of byte-verified archive until RES-2 closed |

---

## 6. Idempotency and failures

| # | Check |
|---|--------|
| 6.1 | Duplicate activate (onboarding) same business id |
| 6.2 | Duplicate config apply skips existing entities |
| 6.3 | API 409/validation errors surfaced in PWA |

---

## 7. Sign-off

Record results in `BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md` § WP4. **NO-GO** for Gate F if any isolation or permission test fails.