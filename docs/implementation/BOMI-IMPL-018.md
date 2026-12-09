# BOMI-IMPL-018 — Tenant activation and access administration

**Status:** In progress (Milestone 1)  
**Tracker:** `BOMI-MVP-LAUNCH-TRACKER-001.md`

## Activation design (step 1.01)

### Lifecycle

| State | Meaning |
| ----- | ------- |
| Draft … Submitted | IMPL-017 Stage 1 (unchanged) |
| Approved | `workflow.approve` review recorded; session `status = approved` |
| **Activated** | Explicit `POST /api/v1/onboarding/:id/activate` with `access.manage_grants` at tenant |
| Operational | Staff provisioned + grants via PWA (steps 1.06+) |

Approval **does not** activate. Activate **does not** run on approve automatically.

### Activate behaviour

1. Idempotent: if `onboarding_activation_outcomes` row exists for session, return IDs.
2. Requires `status = approved`, matching `expectedRevision`, and at least one `approve` review.
3. Reads draft: `business.legalName`, `business.operatingName` (fallback legal), `proposedLocation.name`.
4. Optional `draft.activation.bootstrapAdminUserAccountId` (defaults to session owner).
5. Creates canonical chain: legal_entity → business → brand → branch (Main) → location.
6. Inserts `industry_module_activations` for `food_and_beverage` at business.
7. Bootstrap grants (templates in `bootstrap-grant-templates.ts`) for bootstrap actor.
8. Appends `onboarding_references` for created nodes.
9. Sets session `status = activated`, `scope_type = business`, `scope_id = business_id`.

### Schema

- `database/migrations/0019_onboarding_activation.sql`
- `database/policies/019_onboarding_activation_rls.sql`

### API

- `POST /api/v1/onboarding/:id/activate` body `{ expectedRevision }`

### Hosted apply

Migration `0019` + policy `019` required before activate on production (not applied in this commit batch until owner runs apply helper).