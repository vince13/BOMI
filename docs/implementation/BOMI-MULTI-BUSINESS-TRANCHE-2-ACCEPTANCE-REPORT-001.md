# Multi-Business Tranche 2 — acceptance report (owner review)

**Date:** 30 December 2026  
**Scope:** 0092/0093 security, WP04 matrix, expanded disposable tests, WP02 status  
**Hosted staging / production:** Not authorised by this instruction

---

## 1. Combined 0092/0093 security review

| Area | Finding | Status |
|------|---------|--------|
| Ordering | 0092 permissions + `authorised_operating_contexts` / `actor_may_operate_business`; 0093 replaces/extends those functions, adds scope resolution, activation table, DEFINER helpers | **Satisfactory** for local review |
| Additive DDL | New permissions, functions, `business_activation_requests`; no drops of canonical tables | **Satisfactory** |
| Re-apply | `CREATE OR REPLACE` functions; `ON CONFLICT DO NOTHING` permissions; table create once — re-run on partial DB needs ops care | **Documented** |
| Existing tenants | No data migration; new catalogue permissions inactive until granted | **Compatible** |
| GUC contract | `bomi.tenant_id` then optional `bomi.operating_business_id` after `actor_may_operate_business` | **Implemented locally** |
| Audit architecture | App role cannot insert `audit_events`; activation audit via narrow DEFINER only | **Satisfactory** after hardening |

**Prerequisites:** migrations through **0091** on target.  
**Verification queries:** see [release manifest](./BOMI-MULTI-BUSINESS-0092-0093-RELEASE-MANIFEST-001.md).

---

## 2. SECURITY DEFINER review findings

| Function | Verdict |
|----------|---------|
| `bomi.authorised_operating_contexts` | DEFINER read for cross-RLS discovery; `search_path` hardened; UUID arg is user account id (API passes session actor only) |
| `bomi.provision_independent_tenant_for_initiator` | Documented in [SECURITY-DEFINER review](./BOMI-MULTI-BUSINESS-SECURITY-DEFINER-REVIEW-001.md) |
| `bomi.record_business_activation_audit` | **Hardened** — see §3 |

Residual: DEFINER functions remain **high-trust**; hosted enablement requires owner grant of `shared.initiate_business_activation` only after staging evidence.

---

## 3. `bomi.record_business_activation_audit` — control matrix

| # | Control | Result |
|---|---------|--------|
| 1 | Owner / execution | `SECURITY DEFINER`; owner = migration applier (superuser class on disposable) |
| 2 | `search_path` | `pg_catalog, public` |
| 3 | Caller authorisation | Active member + `actor_may_initiate_business_activation()` |
| 4 | Tenant / business ids | From session GUCs + validated `business_activation_requests` row (`host_tenant_id`, initiator, owner confirm) |
| 5 | Forge actor/tenant/payload | Actor/tenant from GUC; **arrangement read from DB row** (not caller-supplied); fixed action/object_type |
| 6 | Arbitrary audit events | **No** — single whitelisted action; idempotent per request id |
| 7 | Event/payload validation | Row must be owner-confirmed; arrangement ∈ `{model_a, model_b}` from row |
| 8 | Cross-tenant | Denied unless request `host_tenant_id` = session tenant |
| 9 | Direct app insert | **Still prohibited** (REVOKE INSERT + `reject_direct_audit_insert`) |
| 10 | Immutability | Unchanged — no app UPDATE on `audit_events` |
| 11 | Failure / activation state | App confirms in SQL transaction; audit only when prior status was `draft`; confirm without audit row still **awaiting_review** |
| 12 | Execute grant | `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE TO bomi_app` only |

**Not a general-purpose audit API:** one function, one action, one object_type.

---

## 4. Function privilege and execution-grant matrix (0093)

| Routine | SECURITY DEFINER | `GRANT EXECUTE` |
|---------|------------------|-----------------|
| `scope_business_id` | No | `bomi_app` |
| `actor_has_operational_grant_for_business` | No | (0093 grants) |
| `actor_may_operate_business` | No | `bomi_app` |
| `authorised_operating_contexts` | Yes | `bomi_app` |
| `scope_within_operating_business` | No | `bomi_app` |
| `actor_may_view_group_reporting` | No | `bomi_app` |
| `record_business_activation_audit` | Yes | `bomi_app` only |
| `actor_may_initiate_business_activation` | No | `bomi_app` |
| `provision_independent_tenant_for_initiator` | Yes | `bomi_app` only |

---

## 5. Module enforcement matrix (WP04)

| Module | Active business | Tenant check | Scope permission | Descendant scope | Module activation | RLS | Cross-business test | Gap |
|--------|-----------------|--------------|------------------|------------------|-------------------|-----|---------------------|-----|
| Operational reads (generated routes) | GUC → `scopeSql` | Session | `checkScope` + grant | `assertScopeWithinOperatingBusiness` | N/A | Yes | A, G | — |
| Inventory insights / PO lists | **GUC → `scopeSql`** (Tranche 2 follow-up) | Session | Per-route | Assert on explicit scope | N/A (inventory) | Yes | F, L | Low-stock paths only |
| Procurement PO documents | **GUC → `scopeSql`** | Session | procurement.read | Assert | N/A | Yes | Via F/L pattern | Receipt writes not re-tested |
| Finance / business-control POST | Body scope | Session | `requirePermission` | Assert | finance triggers | Yes | Partial | Not in disposable suite |
| Reporting period scope | Query | Session | reporting.read | Assert | N/A | Yes | Deferred | — |
| Group reporting | Tenant aggregate | Session | `view_group_reporting` | N/A | N/A | Yes | E, K | Per-business finance.read filter |
| Forms / workflow | Form scope | Session | workflow grants | Per instance | Template rules | Yes | **Deferred** | No default operating filter |
| Workforce | Employment scope | Session | workforce grants | No default GUC filter | N/A | Yes | **Deferred** | List endpoints |
| Construction / F&B / Hospitality | Row scope | Session | Module grants | Nav + explicit scope | `module_is_active` | Yes | **Deferred** | Industry UIs |
| Assets | Row scope | Session | asset grants | Partial | N/A | Yes | **Deferred** | — |
| Evidence / audit | Tenant + scope | Session | evidence/audit.read | Not list-filtered | N/A | Yes | Audit DEFINER tests | Read lists |
| AI / intelligence | Task scope | Session | ai.* | Partial | Governance | Yes | **Deferred** | Worker GUC propagation **blocked** |
| Background workers | Payload | Worker pool | Separate role | **Not wired** | N/A | Yes | **Blocked** | Operating context not propagated |
| Commerce / storefront | Storefront | Public boundary | commerce | **Deferred** | Commerce schema | Yes | **Deferred** | WP06 |

---

## 6. Test results summary

| Bucket | Count | Classification |
|--------|-------|----------------|
| HTTP Scenarios A–M | 13 | **Locally verified** |
| Original A–E contract | 5 | **Locally verified** |
| Audit DB security cases | 5 | **Locally verified** |
| Module-disabled industry write | — | **Deferred** (disposable bundle scope) |
| Revoked scope grant | — | **Deferred** (add in Tranche 3) |
| PWA stale cache / switch UX | — | **Deferred** |

Evidence: [disposable test evidence](./BOMI-MULTI-BUSINESS-TRANCHE-2-DISPOSABLE-TEST-EVIDENCE-001.md).

---

## 7. Model A / Model B provisioning

| Path | Status | Classification |
|------|--------|----------------|
| Model A — API + confirm + link onboarding | API + confirm + audit | **Implemented locally** |
| Model A — hierarchy + administrator + activate E2E | Not wired to onboarding activate | **Blocked** / Tranche 3 |
| Model B — confirm + `provision_independent_tenant_for_initiator` | HTTP Scenario M | **Locally verified** |
| Model B — PWA tenant switch after provision | Not wired | **Deferred** |
| Duplicate draft requests | Allowed (no uniqueness constraint) | **Gap** — product rule TBD |
| Hosted grants / live provision | Forbidden by instruction | **Not performed** |

---

## 8. R9 and `authority_limits`

| Item | Classification |
|------|----------------|
| IMPL-014 R9 residual | **Blocker for production**; non-blocking for local Tranche 2 disposable gate |
| `authority_limits` enforcement | **Non-blocking residual** — unchanged |
| IMPL-002 `bomi_app` actor exception | **Non-blocking residual** — documented |

---

## 9. Remaining blockers

1. **WP04** — workforce/default lists, forms operating filter, worker GUC propagation, commerce boundary.  
2. **Model A E2E** — onboarding activation → new business in hierarchy + switcher.  
3. **Hosted** — 0092/0093 apply + API/PWA deploy + controlled grant of initiation permission.  
4. **Duplicate activation** policy and constraint.  
5. **`requirePermission`** — does not resolve descendant grants at permission check (operating GUC + exact business grant required on lists).

---

## 10. Proposed hosted staging migration order

1. `database/migrations/0092_multi_business_operating_context.sql`  
2. `database/migrations/0093_multi_business_scope_and_provisioning.sql`  

Post-apply: `pnpm db:verify-multi-business-0092` and `pnpm db:verify-multi-business-0093` (read-only).

---

## 11. Hosted staging deployment manifest

| Step | Action | Owner approval |
|------|--------|----------------|
| 1 | Backup staging database | Required |
| 2 | Apply 0092 then 0093 (admin) | Required |
| 3 | Deploy API build with operating-context + activation controllers | Required |
| 4 | Deploy PWA with switcher + `/businesses/add` | Required |
| 5 | Security smoke: cross-business header 403; group reporting 403 without grant | Required |
| 6 | Grant `shared.initiate_business_activation` to designated owner only | **Explicit** — not automatic |
| 7 | Do **not** grant on production / D Sams until staging Gate S1 | Required |

Detail: [0092/0093 release manifest](./BOMI-MULTI-BUSINESS-0092-0093-RELEASE-MANIFEST-001.md).

---

## Exit condition assessment

| Criterion | Met? |
|-----------|------|
| Combined 0092/0093 security review satisfactory | **Yes** (local review; owner sign-off pending) |
| Module enforcement matrix complete | **Yes** (with explicit gaps/deferrals) |
| Expanded local security suite passes | **Yes** (18/18 disposable) |
| Ready for hosted staging **without** further local work | **No** — Model A E2E + WP04 worker/forms gaps remain for product acceptance |

**Recommendation:** Submit this report for owner review. Request hosted staging approval separately; do not conflate disposable 18/18 with full multi-business acceptance.

---

## Owner assessment (30 December 2026)

Recorded by owner: **18/18 disposable tests passed** and **local security review completed** for owner review. **Tranche 2 not accepted as complete**; **hosted staging not approved** until material gaps are addressed (Model A E2E, worker GUC propagation, Forms/Workforce default context, remaining WP04 gaps or explicit deferral). **Keep 0092/0093 unapplied on hosted staging** until release blockers are reviewed.

---

## Owner assessment (30 December 2026)

Recorded as agreed: **18/18 disposable tests passed**; **local security review complete** for owner review. **Tranche 2 is not complete** and **hosted staging is not approved** until Model A E2E, worker GUC propagation, forms/workforce default context, and remaining WP04 gaps are addressed or explicitly deferred. **0092/0093 remain unapplied on hosted staging** until release blockers are reviewed.