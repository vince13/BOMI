# ADR-001 — BOMI Multi-Business Enablement

**Status:** Accepted (programme mandate, 30 December 2026)  
**Programme:** BOMI Multi-Business Enablement  
**Parent:** TechMaloo Analytica Ltd

## Context

BOMI’s accepted org model (IMPL-003) allows many businesses per tenant and many tenants per user, but the operational PWA bound one tenant per session at login with no business operating context. Milestone 5.01 “Second business” was deferred.

Owner-approved direction requires **both**:

- **Model A** — multiple businesses under one tenant (group).
- **Model B** — independent businesses under separate tenants.

Plus owner-controlled activation, in-app switching, hybrid application deployment, and enforcement of operational scope across modules.

## Decision

### Representation (no parallel identity or isolation system)

| Concept | Schema / mechanism |
| -------- | ------------------- |
| Model A — group member | Additional `businesses` row (and hierarchy) under an **existing** `tenants.id`; shared `tenant_memberships` for group staff. |
| Model B — independent | New `tenants` row + `tenant_memberships` for the owner; canonical hierarchy created on activation. |
| Business ownership | `businesses.owner_user_account_id` (existing authoritative owner on the node). |
| Owner initiation | New catalogue duty `shared.initiate_business_activation` (tenant scope). Activation API checks this explicitly; not inferred from `access.manage_grants` alone. |
| Group reporting | Separate duty `shared.view_group_reporting` (tenant scope); does **not** imply operational access to each business. |
| Operating context | Extend IMPL-002 session: validated `x-operating-business-id` + optional GUC `bomi.operating_business_id` after `bomi.tenant_id` is set. |
| Tenant switch | Update `bomi_tenant_id` cookie + validated membership; then validate business in that tenant. |
| Activation lifecycle | Reuse `onboarding_sessions` draft → submit → approve → activate; extend `draft_content.activation` for arrangement, modules, and admin. Add provisioning states in application layer before `activated`. |

### Non-goals

- No second permission engine, ledger, or RLS bypass.
- No merge of Forms vendors and Procurement suppliers.
- No new generic “business party” tables for relationships already on hierarchy + ownership + grants.

## Consequences

- Modules must read operating business (session GUC or explicit scope parameters) — WP04 matrix drives corrections.
- `bomi.authorised_operating_contexts()` lists businesses where the actor is **owner** or holds an **exact business-scoped** `access_permission_grants` row (v1); descendant-scope grants added in WP04.
- Independent tenant creation requires a controlled provisioning path (SECURITY DEFINER, audited) — WP02.
- Storefront / BFF binding unchanged in principle; WP06 documents registration model.

## Security

- Client-supplied tenant or business IDs remain untrusted; server validates membership, ownership, and grants.
- R9 and `authority_limits` residuals remain programme risks; WP08 tracks blockers for hosted release.

## Evidence

- Migration `0092_multi_business_operating_context.sql`
- Programme tracker: `BOMI-MULTI-BUSINESS-ENABLEMENT-PROGRAMME-001.md`