# BOMI implementation roadmap and closure criteria

Reconciles P00–P21 accepted work, INV-OPS-01, SC (storefront commerce), SC-PAY deferral, and pilot release freeze. **No P22** — phases use existing workstream names.

**Pilot Closure Programme (18 Dec 2026):** consolidated owner report `BOMI-PILOT-CLOSURE-PROGRAMME-OWNER-REPORT-001.md`; evidence `BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md`; integration commit **`f898a3b`** (hosted commerce grant routing verified).

## Completed / accepted (stop — do not reopen without defect)

| Package | Evidence |
|---------|----------|
| Core tenant API + RLS | Core-api disposable specs |
| IMPL-015 business-control | HTTP + OpenAPI tests |
| INV-OPS-01 tranche 1 | Verification record `5d48430` |
| SC foundation → orders, notifications | SC-* implementation records |
| SC-PAY W1/W2, Gate D | Controlled deferral doc |

## Current bounded work (this mandate)

| Phase | Deliverable | Stop condition | Gate |
|-------|-------------|----------------|------|
| **INV-OPS 1.1** | Core-api fixture/schema fixes + docs | Isolation 11/11 green locally | G1 PARTIAL until Docker disk fixed |
| **Owner visibility 1.1** | Nav + public access panel + guides | Owner can reach preview path | G6 PASS (with env caveats for public slug) |

## Next — first controlled business pilot (authorized separately)

| Phase | Deliverable | Depends on | Stop condition |
|-------|-------------|------------|----------------|
| **Pilot DDL** | Hosted migrations for INV-OPS proposals only when authorized | Owner hosted SQL approval | DDL applied + smoke |
| **Pilot UAT** | Business user runs owner guide on staging | Staging env + grants | Signed UAT checklist |
| **Commerce public template** | Vercel template env + Render credentials | Platform owner | One slug renders real catalogue |

## Deferred (explicit owner decision)

| Item | Blocker |
|------|---------|
| SC-PAY provider activation | Credentials |
| SC-ORD COD ×3 | Out of scope |
| Commerce↔inventory stock bridge | Design only |
| Partial procurement receipts / reorder thresholds | Migration proposals |

## Excluded (mandate)

Hosted DDL without approval, production payments, deploy/env changes, `DSams Oven & Table/`, `zList/`.

## Pilot Release Freeze

After **Pilot UAT PASS** + **staging storefront inspectable** + **INV-OPS pilot HTTP green**:

- **No feature development** unless: (1) pilot test failure, (2) security/data-integrity defect, (3) documented unmet requirement, (4) owner-authored new scope.
- Cosmetic/refactor backlog post-pilot only.

## Dependency graph (simplified)

```mermaid
flowchart LR
  subgraph done [Accepted]
    Core[Core API]
    InvOps[INV-OPS t1]
    SC[SC commerce]
  end
  subgraph pilot [Pilot]
    DDL[Hosted DDL optional]
    UAT[Business UAT]
  end
  subgraph defer [Deferred]
    PAY[SC-PAY activate]
    Bridge[Stock bridge]
  end
  Core --> InvOps
  SC --> UAT
  InvOps --> UAT
  DDL --> UAT
  PAY -.-> UAT
```