# SECURITY DEFINER review — `bomi.provision_independent_tenant_for_initiator`

**Migration:** `0093_multi_business_scope_and_provisioning.sql`  
**Status:** Implemented locally — not enabled on hosted tenants.

| Control | Implementation |
|---------|----------------|
| Execution role | `SECURITY DEFINER` — runs as function owner (migration applier / postgres) |
| `search_path` | `pg_catalog, public` only |
| Caller auth | Requires `bomi.current_user_account_id()` and `bomi.current_tenant_id()` from session GUCs (not client input) |
| Initiation gate | `bomi.actor_may_initiate_business_activation()` — exact tenant-scoped `shared.initiate_business_activation` grant |
| Input validation | Trimmed legal name, length ≤ 200 |
| Cross-tenant | New tenant UUID; membership only for session actor; no mutation of other tenants’ businesses |
| Permitted writes | `tenants`, `tenant_memberships`, `audit_events` (host tenant) |
| Audit | `independent_tenant_provisioned` on **host** tenant with actor and new tenant id |
| Grants | `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE TO bomi_app` only |
| Retry | Application layer sets activation `failed` / `provisioning` on `business_activation_requests` |

**Not a general RLS bypass:** function does not set `bomi.tenant_id` to the new tenant; subsequent work must open a new authorised session for the provisioned tenant.

**Hosted grant policy:** Do **not** grant `shared.initiate_business_activation` on production/staging until Gate B2 + S1 evidence and explicit owner approval.

---

## `bomi.record_business_activation_audit`

**Migration:** `0093_multi_business_scope_and_provisioning.sql`  
**Status:** Implemented locally — hardened Tranche 2 follow-up (single-argument; arrangement from row).

| Control | Implementation |
|---------|----------------|
| Execution role | `SECURITY DEFINER`; owner = migration applier |
| `search_path` | `pg_catalog, public` |
| Caller auth | Active tenant member + `actor_may_initiate_business_activation()` |
| Session context | `bomi.current_tenant_id()` / `bomi.current_user_account_id()` only |
| Preconditions | Row in `business_activation_requests` owned by actor, owner-confirmed, same host tenant |
| Payload | Fixed action `business_activation_owner_confirmed`; arrangement from **row**, not parameter |
| Idempotency | Second call for same request id is no-op if audit row exists |
| Permitted writes | Single `INSERT` into `audit_events` |
| Grants | `REVOKE ALL FROM PUBLIC`; `GRANT EXECUTE TO bomi_app` |
| Not general audit API | No caller-supplied action/object_type/payload |

**Disposable tests:** `multi-business-tranche2-audit-database.spec.ts`, Scenario J (HTTP).