# Changelog

## Unreleased

### BOMI-IMPL-001 — Project reconstruction and engineering foundation

- Recorded owner approval of P02, P05, and P10 on 29 November 2026.
- Recorded the infrastructure direction: Vercel, Supabase, Cloudflare R2. AWS is not a default dependency.
- Added the monorepo foundation, tenant row-level security, and the first automated checks.
- Left backend hosting, email, and the monitoring destination pending owner approval.

The P-series remains closed at P21.

### 30 November 2026

- Recorded owner acceptance of BOMI-IMPL-002 at `df4b8d789a9cda78ade696f519bfae61ed529688`, with the exceptions in `docs/implementation/BOMI-IMPL-002.md`.
- Recorded the P20/P21 implementation register. IMPL-003 is specified and not authorised for coding.
- Recorded DEC-024: design Food & Beverage, Hospitality, and Construction together, and implement them in the approved P20 order. P20 and P21 were not amended.
- Arranged the remaining packages so evidence precedes workforce, assets sit with procurement and inventory, and Construction follows Hospitality as a release order. IMPL-003 was narrowed. Coding was not authorised.
- Implemented BOMI-IMPL-003: organisation hierarchy, module activation, the permission catalogue, authority limits, and explicit cross-module grants. The package is not accepted.
- Recorded owner acceptance of BOMI-IMPL-003 on 30 November 2026, with the session-actor exception, future grant enforcement, and unenforced authority limits carried forward. IMPL-006 is the next package. The implementation remains uncommitted.
- Implemented BOMI-IMPL-006: original evidence, separate annotations, catalogue-scoped access, and append-only audit history. The package is not accepted. No storage bucket was created.
- Corrected BOMI-IMPL-006 so every original read, including a read by the registering actor, requires `evidence.read` at that node. An annotation uses the same read permission. The package remains not accepted.
- Implemented BOMI-IMPL-004: departments, teams, positions, workforce members, employment, and assignments. Employment stays distinct from organisational membership and from the login. The package is not accepted.
- Recorded the owner decision that updating an existing department requires both `workforce.read` and `workforce.manage_structure` at that node. The two permissions stay separate. The package remains not accepted.
