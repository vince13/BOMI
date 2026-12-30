# Release manifest — migrations 0092 + 0093 (staging)

**Status:** Prepared — **not applied** (awaiting owner approval per Tranche 2 §6).

## Prerequisites

- Migrations through `0091` applied on target.
- API build includes Tranche 1–2 operating-context and business-activation controllers.
- PWA build includes business switcher and `/businesses/add`.

## Apply order (admin connection)

1. `database/migrations/0092_multi_business_operating_context.sql`
2. `database/migrations/0093_multi_business_scope_and_provisioning.sql`

## Verify (read-only)

```bash
MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092
MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093
pnpm test:multi-business-tranche2
```

```sql
-- Permissions
SELECT code FROM permissions WHERE code LIKE 'shared.%business%' OR code = 'shared.view_group_reporting';
-- Functions executable by bomi_app
SELECT proname FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'bomi' AND proname IN (
   'authorised_operating_contexts', 'actor_may_operate_business',
   'scope_within_operating_business', 'record_business_activation_audit',
   'provision_independent_tenant_for_initiator'
 );
-- Activation table RLS
SELECT relrowsecurity FROM pg_class WHERE relname = 'business_activation_requests';
```

## Post-apply checks

- `shared.initiate_business_activation` and `shared.view_group_reporting` exist in `permissions`.
- `bomi.authorised_operating_contexts`, `bomi.actor_may_operate_business`, `bomi.scope_within_operating_business` executable by `bomi_app`.
- `business_activation_requests` RLS enabled.

## Recovery

- Additive only; rollback = restore pre-migration snapshot (Supabase backup). Dropping 0093 removes activation table and replaces functions with 0092 versions.

## Security smoke (after deploy)

- Cross-business header mismatch → 403 `operating_context_scope_mismatch`.
- Group summary without `shared.view_group_reporting` → 403.