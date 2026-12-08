# BOMI — Authority limits specification 001

**Date:** 8 December 2026 (Workstream A / STEP-09).  
**Status:** **Specification approved for planning** — **`authority_limits.enforcement` remains `not_enforced`**. Activation requires a separate owner decision and implementation package.

**Sources:** `database/migrations/0002_organisation_hierarchy.sql`, `0006_grant_administration.sql`, `IMPL-003`, `IMPL-005`, `IMPL-007`, `deferred-scope-register.md`.

---

## 1. Purpose

`authority_limits` records **decision ceilings** (amount and currency) for a **role** at an **organisation scope** against a **permission**. Today every row is stored with `enforcement = 'not_enforced'`. Workflow separation-of-duties and exact-node permissions remain authoritative for approvals.

Limits are intended to answer: *“May this role-holder approve or commit up to amount X at this node for this permission?”* without replacing workflow engines or financial posting rules.

---

## 2. Data model (existing)

| Column | Role |
| ------ | ---- |
| `tenant_id`, `scope_type`, `scope_id` | Exact-node boundary (tenant scope: `scope_id` NULL) |
| `role_id` | Limit applies to holders of this role at the scope |
| `permission_id` | Catalog permission being capped |
| `limit_amount`, `currency_code` | Numeric ceiling; currency required when amount present |
| `enforcement` | **Fixed `not_enforced`** until activation migration |
| `status` | `active` / `withdrawn` |

Administration triggers (`authority_limits_administration` in `0006`) require grant-administration permissions — limits cannot be silently inserted without audit path.

---

## 3. Intended enforcement behaviour (when activated)

| Rule | Behaviour |
| ---- | --------- |
| **A-LIM-01** | Evaluation occurs **only** at workflow decision / approval commit points that already require workflow permissions — not on raw table INSERT by `bomi_app`. |
| **A-LIM-02** | Compare **proposed commitment amount** (invoice, payment request, procurement approval, etc.) against the **effective limit** for the actor’s role(s) at the **exact scope** of the operation. |
| **A-LIM-03** | If no active limit row exists for permission+scope+role, **no limit applies** (fail-open on limits only — permissions still required). |
| **A-LIM-04** | If amount exceeds limit, **reject** with structured error (`403` / domain code) — no partial auto-approval. |
| **A-LIM-05** | Limits never **raise** permissions; they only cap actions already allowed by grants + RLS. |
| **A-LIM-06** | Multi-currency: compare only when `currency_code` matches operation currency; cross-currency requires explicit future FX policy (not in initial activation). |
| **A-LIM-07** | Database `enforcement` column moves to an activated enum only via owner-approved migration; default remains `not_enforced` until then. |

---

## 4. Integration points (implementation backlog)

| Domain | Touchpoint |
| ------ | ---------- |
| Workflow | `recordWorkflowDecision`, delegation paths (`IMPL-005`) |
| Finance | Posting and payment approval hooks (`IMPL-007`) |
| Procurement | Requisition / PO approval thresholds (`IMPL-008`) |
| HTTP | Business-Control POST APIs (`IMPL-015`) — return limit breach in API filter |
| Reporting | Read-only exception reports (`IMPL-010`) — no mutation |

**Out of scope for activation v1:** Construction quantity limits (P10), F&B POS discounts, AI auto-posting.

---

## 5. Verification plan (post-activation)

1. Disposable matrix: role under limit approves; over limit refused; unrelated permission unaffected.
2. Tenant isolation: limits not visible across tenants.
3. Regression: `tenant-isolation.mjs` continues to assert `not_enforced` **until** activation migration is applied.
4. Nest integration tests on workflow/finance controllers with seeded limits.

---

## 6. Owner decisions required before activation

1. Approve **enforcement = 'enforced'`** (or named active value) schema change.
2. Confirm **currency policy** (single-currency pilot vs multi-currency).
3. Confirm **which permission IDs** are limit-eligible in pilot (finance vs procurement subset).
4. Accept break-glass behaviour when DB owner bypasses (RES-3–8 unchanged).

---

## 7. Workstream A outcome

This document **closes STEP-09 specification**. No migration, no trigger changes, no HTTP behaviour changes in Workstream A.