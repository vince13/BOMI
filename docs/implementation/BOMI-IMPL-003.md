# BOMI-IMPL-003

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026. The owner accepted the closure report and the working tree reviewed that day. HEAD remains `00ee05f8e28aba69e9b5cd19c8bdef35de3ac4eb`. The implementation is not in that commit. This acceptance does not commit, push, or provision anything.

Name: Organisation, tenant hierarchy and delegated authority.

Revised 30 November 2026 when the owner adopted the structure arrangement. Departments, teams, employment, projects, and approval execution are outside this package.

## Objective

Establish the organisational and authorisation records that Food & Beverage, Hospitality, and Construction will share. The model is designed for all three now. This package does not build any of the three modules.

## In scope

- Tenant and organisation hierarchy. A tenant may contain many legal entities, businesses, brands, branches, and locations.
- An explicit record of which industry modules are active, and on which of those nodes. The allowed modules are Food & Beverage, Hospitality, and Construction. A node may have one, two, or all three. Absence of a record means the module is off.
- One business may run more than one industry. The model must not store a single industry as the business’s only classification.
- Organisational membership and the relationships among those records.
- A role and permission catalogue that can name a shared duty or a duty an industry module will later use. Supabase Auth remains the login mechanism. BOMI owns the catalogue. The catalogue may name duties that conflict. It does not execute an approval.
- Delegated authority and decision limits scoped to the tenant, a legal entity, a business, a brand, a branch, or a location.
- Cross-module access as its own grant. Activating two modules does not by itself let one read or change the other. A grant names the actor, the source, the target, the action, and the scope, and it is audited.
- One authoritative owner for each organisational record.
- History of access-control, activation, grant, and organisational changes.
- Tenant isolation for every new tenant-owned table, using the IMPL-002 session.

## Left to the next packages

- IMPL-006 owns evidence capture, preservation, and access rules. This package only records the organisational changes themselves.
- IMPL-004 owns departments, teams, employment, and assignment. The hierarchy must let that package place the same person in a shared structure and in an industry structure without copying the person or assuming one industry.
- IMPL-005 owns workflow execution, approval routing, and separation-of-duties enforcement.
- IMPL-013 owns construction projects. This package does not create a project register.

## Already done in IMPL-002 and IMPL-001

Do not rebuild these:

- HS256 verification, issuer, audience, and expiry checks.
- `openAuthorisedSession`, `bomi.user_account_id`, and `bomi.tenant_id`.
- `user_accounts` as the login identity. It is not an employment record.
- The six foundation tables, forced RLS, and the `bomi_app` / `bomi_login` role split.
- The R2 presign adapter.

## Planning sources

P04 for the core boundary. P05 for organisation, not workforce. P09, P10, and P11 for the three module identities that activation may name. P13 for authority. P14 for one modular monolith. P17 for tenant-owned relational data and RLS. DEC-024 for designing all three industries before any one of them is built. P20 Stage 1 for what this package still owes. P21 domain items 2 and 3 for its place in the engineering order.

## Dependencies

Accepted IMPL-002. No live Supabase project is required to specify or, later, to implement the model against local PostgreSQL. Creating a Supabase project remains a separate owner gate.

## Exclusions

Departments, teams, workforce records, projects, workflow execution, finance, procurement, inventory, assets, industry screens, industry workflows, AI, live client data, and production provisioning. Naming Hospitality or Construction in an activation record is not permission to build those modules.

## Acceptance

The owner accepted this package on 30 November 2026, on the closure report of the same date. The review that preceded acceptance stays in that report.

Conditions carried forward:

1. The IMPL-002 exception remains. A credential that can assume `bomi_app` can still set the session actor before a trigger reads it. IMPL-003 does not close that exception.
2. IMPL-009, IMPL-012, and IMPL-013 must apply this grant check to every protected cross-module operation on their own tables. The trigger on `cross_module_operations` does not cover a future table by itself.
3. Approval enforcement stays in IMPL-005.
4. A stored authority limit is `not_enforced`. It is not an approval.

## Implementation record

The hierarchy is `legal_entities`, `businesses`, `brands`, `branches`, and `locations`. A business has no industry column. `industry_module_activations` turns a module on for a node. A protected cross-module operation is an insert into `cross_module_operations`, and the database rejects it unless the session grant matches that actor, action, and node. The closure evidence is `BOMI-IMPL-003-closure-report.md`. The owner accepted the package with the four conditions above.

The permission catalogue is seeded and is not writable by `bomi_app`. `permission_conflicts` names the receipt and payment conflict. It does not route an approval. `authority_limits` records a limit. `organisational_memberships` links a login to a node and is not an employment record.

On 30 November 2026 the owner required `access.manage_grants` for grant administration. That permission is IMPL-005. It does not change the accepted organisation model. Insert and update of `roles`, `role_permissions`, `authority_limits`, `module_access_grants`, and `organisational_memberships` now require `access.manage_grants` at the exact scope. There is no separate role-assignment table. A role and its permissions are tenant-root rows. A module grant, an authority limit, and an organisational membership use the node on the row. The acceptance conditions above are unchanged. This paragraph records the authorised follow-on. It does not replace the acceptance.

Each organisational change inserts an `audit_events` row. There is no HTTP route. Departments, projects, workflow execution, and industry screens are not in this package. No live Supabase project was created.
