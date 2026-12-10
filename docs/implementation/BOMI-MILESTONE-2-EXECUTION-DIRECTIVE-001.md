# BOMI — Milestone 2 execution directive

## D Sams production tenant

**Objective:** Establish **D Sams Oven & Table** as the first properly provisioned customer business on BOMI's reusable multi-tenant production platform.

**Prerequisite:** Milestone 1 **owner-accepted** (10 December 2026). IMPL-018 hosted execution passed.

**Tenant distinction (mandatory):**

| Tenant | UUID (known) | Purpose |
|--------|----------------|---------|
| G-C4 assurance | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | Platform assurance / G-C4 / G-INDUSTRY — **do not use as D Sams** |
| IMPL-018 pilot | `a0190180-0000-4000-8000-000000000001` | Launch-spine smoke — **do not reuse as D Sams** |
| **D Sams production** | *Allocated at 2.02* | Dedicated `tenants` row + onboarding activation — **new UUIDs only** |

Assurance business scope: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`. D Sams canonical business **must not** reuse this id.

---

## Work package 1 — Owner readiness and configuration reconciliation

**Tracker:** **2.01** (+ Gate A/B/C/F alignment)  
**Status:** 🟡 **IN PROGRESS** (engineering reconciliation); 📋 **OWNER** (workbook data)

1. Inspect Gate B workbook, governance (`D-SAMS-*`), configuration template, `d-sams-configuration.local.json` (assurance only today), and `scripts/pilot/*`.
2. Reconcile Gate A (policy — **passed** 5 Dec 2026), Gate B (workbook), Gate C (staging/R9), Gate F (pilot go-live).
3. List outstanding owner-provided information ([D-SAMS-OWNER-DECISION-REGISTER-001.md](./D-SAMS-OWNER-DECISION-REGISTER-001.md)).
4. Reconcile assurance configuration shape vs D Sams operating model (bakery + restaurant, Ogbosi).
5. Deliver: [BOMI-MILESTONE-2-WP1-CONFIGURATION-READINESS-REPORT-001.md](./BOMI-MILESTONE-2-WP1-CONFIGURATION-READINESS-REPORT-001.md).
6. Flag gaps that would require engineering assumptions — **stop there**.

**Rules:** Do not invent staff, products, stock quantities, balances, locations, or policies.

---

## Work package 2 — Tenant establishment preparation

**Tracker:** **2.02–2.03** prep (execution blocked until Gate B)  
**Status:** 🟡 **IN PROGRESS** (runbook)

Prepare exact sequence:

- Dedicated tenant creation (admin or approved API — no assurance UUIDs).
- Onboarding session → submit → approve → **activate** (IMPL-018).
- Bootstrap admin grants + canonical org from activation.
- Initial administrator via **supported invite** (`0020` + PWA).
- Bakery/restaurant structure (departments, locations per Gate B).
- F&B module activation at business scope.
- Tenant-scoped grants and role templates via PWA only.

Deliver: [BOMI-MILESTONE-2-WP2-TENANT-PROVISIONING-RUNBOOK-001.md](./BOMI-MILESTONE-2-WP2-TENANT-PROVISIONING-RUNBOOK-001.md).

---

## Work package 3 — Configuration and operational implementation

**Tracker:** **2.02–2.07**  
**Status:** ❌ **BLOCKED** on Gate B owner data

When owner-approved Gate B data exists:

- Create D Sams tenant through approved process.
- Onboard → approve → activate.
- Apply master data via `apply-d-sams-configuration.mjs` against **D Sams tenant/scope IDs** (new `d-sams-production.local.json`, gitignored).
- Bakery/restaurant ops structure; real staff invites; PWA grants; opening stock/finance **after owner approval**.
- Verify with `d-sams-verify-configuration.mjs` on **D Sams scope**.

**Rules:** No assurance IDs as production records; no silent data edits.

---

## Work package 4 — Production verification

**Tracker:** **2.08–2.09** + **M1** decisive test  
**Status:** ❌ **NOT STARTED** (requires WP3)

Verify: isolation, real admin login, staff/templates, permission revoke, bakery/restaurant workflows, catalogue/production/waste/service/inventory, procurement/finance (pilot scope), evidence, opening balances, idempotency. Record test transactions vs live business.

---

## Work package 5 — Pilot readiness

**Tracker:** **2.09–2.10**, **3.06–3.07**  
**Status:** ❌ **NOT STARTED**

Daily ops walkthrough, training checklist, parallel-operation plan, owner acceptance register. **Dispatch/return disabled** unless Gate A policy formally updated ([D-SAMS-GATE-A-OWNER-APPROVAL-001.md](./D-SAMS-GATE-A-OWNER-APPROVAL-001.md) prohibits unsupported dispatch).

Technical success ≠ unrestricted live operations.

---

## Restrictions (non-negotiable)

- No D Sams-specific hardcoding in application code.
- No weakening tenant isolation, RLS, auth, or permission enforcement.
- No public self-registration.
- No destructive database changes without backup + owner approval.
- No unapproved production grants.
- No premature Gate A/B/C/F closure.
- Credentials and `*.local.json` stay out of Git.
- Preserve migration history and registers.

---

## Delivery expectations

Coordinated work packages; one consolidated report:

[BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md](./BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md)

Includes: completed work, owner dependencies, provisioning evidence (when available), verification, isolation, walkthrough, open gates, **GO/NO-GO**.