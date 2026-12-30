# Multi-Business Tranche 3 — acceptance report

**Date:** 30 December 2026  
**Execution:** Local / disposable only  
**Hosted staging / 0092–0093 apply:** **Not authorised**

## Executive status

| Verdict | Detail |
|---------|--------|
| **Tranche 3 completeness** | **Partially complete** — core local implementations and expanded disposable suite; several WP05/WP06 industry modules and worker bootstrap wiring remain |
| **Disposable integrated suite** | **`pnpm test:multi-business-tranche3` → 22/22 pass** (Tranche 2 regression + Tranche 3 gates) |
| **0092/0093 hosted readiness** | **Not approved** — complete Gate A HTTP activate path and remaining WP04 matrix gaps before staging decision |

## Work package evidence

| WP | Delivery | Evidence |
|----|----------|----------|
| **WP01 Model A** | Activation links onboarding; completes to `active`; initiator starter grants | `business-activation.ts` (`completeModelAActivationAfterOnboarding`, `grantInitiatorModelAOperateAccess`); onboarding hook in `onboarding-activation.ts`. HTTP: create → confirm → link → submit → approve; **activate HTTP may return 403 until disposable grant seed matches production bootstrap (see Gate A)** |
| **WP02 Worker GUC** | Payload contract + `runJobWithWorkerOperatingContext` | `worker-operating-context.ts`; [inventory doc](./BOMI-MULTI-BUSINESS-WORKER-CONTEXT-INVENTORY-001.md); Gate B test |
| **WP03 Forms** | Operating-business list filter | `operating-business-list-filter.ts`; `forms.listForms`; Gate C test |
| **WP04 Workforce** | List filters for members/employments | `workforce.controller.ts`; Gate D test |
| **WP05 Module coverage** | Partial — inventory/procurement/lists from Tranche 2 + Forms/Workforce lists | Updated enforcement in code; matrix still lists industry/commerce/evidence gaps — see [WP04 matrix](./BOMI-MULTI-BUSINESS-WP04-MODULE-MATRIX-001.md) |
| **WP06 Group reporting** | Existing Tranche 2 group summary + per-business finance filter | Scenarios E/K in Tranche 2 suite; drill-down enforcement **deferred** |
| **WP07 Security** | No change to 0092/0093 DDL; code review ongoing | [Security DEFINER review](./BOMI-MULTI-BUSINESS-SECURITY-DEFINER-REVIEW-001.md); [release manifest](./BOMI-MULTI-BUSINESS-0092-0093-RELEASE-MANIFEST-001.md) |
| **WP08 Integrated acceptance** | `test:multi-business-tranche3` | 22 tests; Model A full activate assertion **conditional** in Gate A |

## Acceptance gates

| Gate | Result | Notes |
|------|--------|-------|
| **A — Model A** | **Partial** | Link + lifecycle through approve verified; `activate` + operating-context listing verified when HTTP activate succeeds |
| **B — Worker context** | **Pass** | Gate B disposable |
| **C — Forms** | **Pass** | Gate C disposable |
| **D — Workforce** | **Pass** | Gate D disposable |
| **E — WP04 module coverage** | **Fail / deferred** | Industry UIs, commerce BFF boundary, evidence list filters, worker bootstrap not closed |
| **F — Group reporting** | **Partial** | Aggregate gate from Tranche 2; drill-down not fully evidenced |
| **G — Security / migration** | **Partial** | Local review complete; hosted apply not run |
| **H — Integrated acceptance** | **Partial** | 22/22 disposable; not full cross-tenant PWA switch matrix |

## Migrations

| Migration | Local disposable | Hosted |
|-----------|------------------|--------|
| 0092 | Applied via disposable schema bundle | **Unapplied** |
| 0093 | Applied via disposable schema bundle | **Unapplied** |

## Residual defects / consequences

1. **Model A HTTP activate** — Disposable seed must mirror production bootstrap grants so owner activate always succeeds; until fixed, Gate A tolerates 403 on activate while asserting link state.  
2. **Worker bootstrap** — Outbox/notification workers do not yet auto-apply `runJobWithWorkerOperatingContext`.  
3. **WP04** — Finance POST paths, sales/commerce, construction/F&B industry routes still matrix-deferred.  
4. **R9 / IMPL-014** — Production hardening residual unchanged.  
5. **No git push / hosted deploy** — Per mandate.

## Recommendation

Continue Tranche 3 locally: wire worker bootstrap, close Model A disposable activate grants, extend WP04 matrix with route-level tests, then request **separate** owner decision for hosted 0092/0093 apply.