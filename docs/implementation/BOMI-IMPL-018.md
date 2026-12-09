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

Before activate on production, apply (in order):

- `database/migrations/0019_onboarding_activation.sql` + `database/policies/019_onboarding_activation_rls.sql`
- `database/migrations/0020_tenant_member_provision.sql` (invites)
- `database/migrations/0021_onboarding_activation_grants.sql` (activation bootstrap grants at new business scope)

Disposable M0: `node scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs --run-test`.

## Role templates (steps 1.12–1.13)

Catalogue: `apps/server/src/modules/organisation/application/role-templates.ts`

| Template id | Scope | Use |
| ----------- | ----- | --- |
| `tenant_bootstrap_admin` | Tenant | First administrator: grant admin, workflow, workforce, audit read |
| `business_fb_operations_admin` | Business | Full F&B + inventory + procurement + finance at one business |
| `business_fb_kitchen_operator` | Business | Kitchen production and stock movement |
| `business_fb_service_staff` | Business | Service orders, dispatch, returns |

**API**

- `GET /api/v1/organisation/role-templates` — list bundles (tenant `access.manage_grants`)
- `POST /api/v1/organisation/role-templates/:templateId/apply` — body `{ actorUserAccountId, scopeType, scopeId }`; idempotent inserts; refuses self-grant

**PWA:** `/management/access` → **Apply role template**

Each permission code is inserted into the correct `*_permission_grants` table. `audit.read` is always tenant-scoped even inside business-oriented bundles.

## People, invites, and workforce linkage (steps 1.14–1.16)

| Step | API / UI |
| ---- | -------- |
| **1.14** | `PATCH /api/v1/workforce/members/:id` body `{ userAccountId }` — link login once; PWA link form on `/management/people` |
| **1.15** | `POST /api/v1/organisation/directory/tenant-invites` body `{ email }` — Supabase invite + `bomi.provision_tenant_login_membership` |
| **1.16** | `POST /api/v1/workforce/staff-onboarding` — invite + member + employment + optional role template; **Add staff** on `/management` may pass `userAccountId` |

**Hosted:** apply `database/migrations/0020_tenant_member_provision.sql` via `node scripts/database/apply-tenant-member-provision-migration.mjs`. API needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for email invites.