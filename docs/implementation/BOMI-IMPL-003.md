# BOMI-IMPL-003

Status: **specification for owner review**. Implementation is not authorised.

Name: Organisation, tenant hierarchy and delegated authority.

Revised 30 November 2026 for DEC-024. The previous draft treated later modules as consumers of one hierarchy. It did not say that one tenant can run more than one industry, or that activation and cross-module access are explicit records. This revision adds those rules. It still does not authorise coding.

## Objective

Establish the organisational and authorisation records that Food & Beverage, Hospitality, and Construction will share. The model is designed for all three now. This package does not build any of the three modules.

## In scope

- Tenant and organisation hierarchy. A tenant may contain many legal entities, businesses, brands, branches, sites, and locations.
- An explicit record of which industry modules are active, and on which organisational node. The allowed modules are Food & Beverage, Hospitality, and Construction. A node may have one, two, or all three. Absence of a record means the module is off.
- One business may run more than one industry. The model must not store a single industry on the business as its only classification.
- Organisational membership and the relationships among those records.
- A role and permission catalogue that can name a shared duty or an industry-specific duty. Supabase Auth remains the login mechanism. BOMI owns the catalogue.
- Delegated authority and decision limits. A limit can be scoped to the tenant, a legal entity, a business, a branch, a location, a department, a project, or an operational function. A project scope here is an authority boundary. It is not the Construction project-controls module.
- Separation-of-duties foundations that apply to shared operations and to industry-specific operations. The workflow engine that executes approvals is IMPL-005.
- Cross-module access as its own grant. Activating two modules does not by itself let one read or change the other. A grant names the actor, the source, the target, the action, and the scope, and it is audited.
- One authoritative owner for each organisational record.
- History of access-control, activation, grant, and organisational changes.
- Tenant isolation for every new tenant-owned table, using the IMPL-002 session.

## What IMPL-004 must be able to attach

This package does not create employment records. The hierarchy must let a later workforce package place the same person in a shared structure and in an industry-specific structure without copying the person or assuming one industry.

## Already done in IMPL-002 and IMPL-001

Do not rebuild these:

- HS256 verification, issuer, audience, and expiry checks.
- `openAuthorisedSession`, `bomi.user_account_id`, and `bomi.tenant_id`.
- `user_accounts` as the login identity. It is not an employment record. Employment waits for IMPL-004.
- The six foundation tables, forced RLS, and the `bomi_app` / `bomi_login` role split.
- The R2 presign adapter. Evidence workflow waits for IMPL-006.

## Planning sources

P04 for the core boundary. P05 for organisation, not yet workforce. P09, P10, and P11 for the three module identities that activation may name. P13 for authority and separation of duties. P14 for one modular monolith. P17 for tenant-owned relational data and RLS. DEC-024 for designing all three industries before any one of them is built.

## Dependencies

Accepted IMPL-002. No live Supabase project is required to specify or, later, to implement the model against local PostgreSQL. Creating a Supabase project remains a separate owner gate.

## Exclusions

Workforce records, workflow execution, finance, procurement, inventory, industry screens, industry workflows, AI, live client data, and production provisioning. Naming Hospitality or Construction in an activation record is not permission to build those modules.

## Acceptance, when implementation is later authorised

P21 conditions that match this scope: backend enforcement, tenant tests, permission tests, audit of organisational changes, and disclosed limitations. Tests must cover a tenant with one module, two modules, and all three, including a business that is not confined to one industry, and a cross-module read that fails closed without a grant. This file does not accept that work. No code has been written for it.
