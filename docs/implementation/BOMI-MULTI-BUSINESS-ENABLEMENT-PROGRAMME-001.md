# BOMI Multi-Business Enablement — Programme Report

**Date:** 30 December 2026  
**Status:** In progress (Tranche 1 — foundation)  
**Mandate:** Owner-approved Coordinated Engineering Implementation Mandate

## Gate status

| Gate | Status | Evidence |
|------|--------|----------|
| **A — Architecture** | In progress | `BOMI-MULTI-BUSINESS-ENABLEMENT-ADR-001.md` |
| **B — Provisioning / activation** | Not started (product journey partial) | Onboarding extension planned |
| **C — Identity / switching** | Implemented locally (Tranche 1) | Operating context API + PWA switcher |
| **D — Operational isolation** | In progress | Tranche 2: `scope_within_operating_business`, list `scopeSql`, matrix doc |
| **E — Industry onboarding** | In progress | Construction templates + multi-module activate hook |
| **F — Hybrid application** | Not started | WP06 |
| **G — Release readiness** | Not started | |

## Work package status

| WP | Lead (engineering) | Status |
|----|-------------------|--------|
| WP01 Architecture | Architecture | **In progress** — ADR-001, ownership matrix below |
| WP02 Owner activation | Product/API | **In progress** — `business_activation_requests`, APIs, Model B DEFINER |
| WP03 Switching | Identity/PWA | **Implemented locally** — contexts list, cookies, switch route |
| WP04 Module enforcement | Domain | **In progress** — matrix + core read/reporting paths |
| WP05 Industry onboarding | Onboarding | **In progress** — construction role template + module loop |
| WP06 Hybrid apps | Integration | **Not started** |
| WP07 Reporting | PWA/reads | **In progress** — dashboard + `group-operational-summary` API |
| WP08 Security | Platform | **In progress** — DEFINER review, tranche-2 HTTP tests, R9 classify in Tranche 2 report |

## Ownership and permission matrix

| Action | Required authority | Model A | Model B |
|--------|-------------------|---------|---------|
| Initiate “Add a business” | `shared.initiate_business_activation` @ tenant | Same tenant | New tenant request after owner confirms independent |
| Confirm activation | Session owner + approve workflow / grants admin | Onboarding activate | Provision tenant + membership + activate |
| Operate in business | Business owner OR business-scoped grants | Per business | Per tenant’s business |
| Group consolidated report | `shared.view_group_reporting` @ tenant | Explicit | Not automatic across tenants |
| Platform support provision | Existing admin runbooks + audit | Assisted only | Assisted only |

## Database changes (Tranche 1)

| Migration | Purpose |
|-----------|---------|
| `0092_multi_business_operating_context.sql` | Permissions, `authorised_operating_contexts`, `actor_may_operate_business`, session GUC helper |

No hosted apply without owner approval (§8 mandate).

## API / UI (Tranche 1)

| Change | Path |
|--------|------|
| List operating contexts | `GET /api/v1/auth/operating-contexts` |
| Session includes operating business | `GET /api/v1/auth/session` |
| Operating business header | `x-operating-business-id` |
| BFF switch | `POST /api/session/operating-context` |
| Add business entry | `/businesses/add` |
| Shell switcher | `BusinessContextSwitcher` |

## Classification key

Not started · In progress · Implemented locally · Locally verified · Hosted staging verified · Production verified · Deferred · Blocked

## Next owner decisions

1. Hosted staging apply of `0092` and deploy API/PWA Tranche 1.
2. Confirm default for users with one business only (auto-select vs always show selector).
3. Approve SECURITY DEFINER tenant provisioning shape for Model B (WP02).