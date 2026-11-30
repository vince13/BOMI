# BOMI-IMPL-003

Status: **specification for owner review**. Implementation is not authorised.

Name: Organisation, tenant hierarchy and delegated authority.

## Objective

Establish the organisational and authorisation records that every later module uses. This package does not build Hospitality, Construction, or Food & Beverage.

## In scope

- Tenant and organisation hierarchy under the existing tenant.
- Legal entities, businesses, and brands.
- Branches, sites, and operating locations.
- Organisational membership and the relationships among those records.
- A role and permission catalogue. Supabase Auth remains the login mechanism. BOMI owns the catalogue.
- Delegated authority and decision limits.
- Separation-of-duties foundations. The workflow engine that executes approvals is IMPL-005.
- One authoritative owner for each organisational record.
- History of access-control and organisational changes.
- Tenant isolation for every new tenant-owned table, using the IMPL-002 session.

## Already done in IMPL-002 and IMPL-001

Do not rebuild these:

- HS256 verification, issuer, audience, and expiry checks.
- `openAuthorisedSession`, `bomi.user_account_id`, and `bomi.tenant_id`.
- `user_accounts` as the login identity. It is not an employment record. Employment waits for IMPL-004.
- The six foundation tables, forced RLS, and the `bomi_app` / `bomi_login` role split.
- The R2 presign adapter. Evidence workflow waits for IMPL-006.

## Planning sources

P04 for the core boundary. P05 for organisation, not yet workforce. P13 for authority and separation of duties. P14 for one modular monolith. P17 for tenant-owned relational data and RLS.

## Dependencies

Accepted IMPL-002. No live Supabase project is required to specify or, later, to implement the model against local PostgreSQL. Creating a Supabase project remains a separate owner gate.

## Exclusions

Workforce records, workflow execution, finance, procurement, inventory, industry screens, AI, live client data, and production provisioning.

## Acceptance, when implementation is later authorised

P21 conditions that match this scope: backend enforcement, tenant tests, permission tests, audit of organisational changes, and disclosed limitations. This file does not accept that work. No code has been written for it.
