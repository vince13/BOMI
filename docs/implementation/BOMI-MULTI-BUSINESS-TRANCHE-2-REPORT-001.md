# BOMI Multi-Business Enablement — Tranche 2 Report

**Date:** 30 December 2026  
**Scope:** WP04 (lead), WP02, WP07, WP08, migration review

## Summary

Tranche 2 implements the **enforceable operating-context contract** (descendant-scope business resolution, list filtering, permission + scope asserts), **business activation lifecycle** (Model A/B API + SECURITY DEFINER independent tenant provision), and **group reporting gate**. Local HTTP/DB tests added; **hosted staging not executed**.

## Files changed (principal)

| Area | Paths |
|------|--------|
| Migrations | `0093_multi_business_scope_and_provisioning.sql` (+ `0092` from Tranche 1) |
| Enforcement | `operating-context-enforcement.ts`, `require-permission.ts`, `operational-list-query.ts`, `operational-read.controller.ts`, `reporting-operational.controller.ts` |
| Provisioning | `business-activation.ts`, `business-activation.controller.ts` |
| Tests | `multi-business-tranche2-http-database.spec.ts` |
| Docs | WP04 matrix, SECURITY DEFINER review, release manifest, programme updates |

## Gate status

| Gate | Status |
|------|--------|
| **D1** Operating-context contract | **In progress** — matrix + code; ADR-001 |
| **D2** Operational isolation | **Implemented locally** — representative reads + negative header test |
| **B1** Model A | **In progress** — activation API + onboarding link; full activate E2E pending |
| **B2** Model B | **Implemented locally** — provision function + HTTP |
| **B3** Activation lifecycle | **In progress** — states on `business_activation_requests`; not all transitions wired to UI |
| **W1** Group reporting | **Implemented locally** — `group-operational-summary` |
| **S1** Security | **In progress** — DEFINER reviewed; R9/**authority_limits** classified below |
| **T1** Integrated local | **Locally verified** — 18/18 disposable (A–M + audit); not full acceptance |

## R9 / authority_limits (WP08)

| Item | Classification |
|------|----------------|
| R9 platform hardening (IMPL-014 residual) | **Blocker for production**; **non-blocking for local Tranche 2** if disposable tests pass |
| `authority_limits` not enforced | **Non-blocking residual** — unchanged; not expanded in this tranche |
| IMPL-002 `bomi_app` actor exception | **Non-blocking residual** — documented |

## Known limitations

- Industry module UIs and workforce lists not fully default-scoped to operating business.
- Worker/queue context propagation not implemented.
- No hosted verification; no `shared.initiate_business_activation` on D Sams tenant.
- Screenshots / PWA owner journey for Model B tenant switch after provision — pending UX wiring.

## Owner approvals required

1. Hosted apply of **0092+0093** on staging target.  
2. Deploy API + PWA builds.  
3. Grant `shared.initiate_business_activation` only after Gate S1 on staging.  
4. Gate T1 sign-off after `multi-business-tranche2-http-database.spec.ts` green on CI/disposable runner.

## Next actions

- Wire PWA to business-activation APIs (confirm + Model B provision).  
- Extend `operational-insights` / procurement list modules with `readOperatingBusinessIdForLists`.  
- Complete Model A E2E: activation request → onboarding → activate → second business in switcher.  
- Hosted staging runbook execution when approved.