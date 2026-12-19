# Management workspace — scope-aligned design

**Status:** Active (19 December 2026)  
**Companion:** `BOMI-MANAGEMENT-WORKSPACE-TRANCHE-2-IMPLEMENTATION-REPORT-001.md`

## Principles

| Layer | Tenant-wide | Scoped (org node) |
|-------|-------------|-------------------|
| **Security boundary** | Yes — memberships, sign-in, audit **store** | — |
| **Operational truth** | — | Departments, teams, positions, members, employments, assignments |
| **Who may edit** | Tenant admins for access/audit read | Grants at `legal_entity` … `location` only |
| **Audit visibility** | One log per tenant; filter by scope in UI | Events carry `scopeType` / `scopeId` in payload |

Grants at **Business** do not cover **Branch** or **Location** unless explicitly granted there.

## Product decisions (plain language)

### Staff “delete”

Use **archive** (`status = archived`). Hard delete is avoided so assignments and history stay truthful.

### Login link (People & team vs Management hub)

- **Staff record** = workforce person (name, status, org scope).
- **Login** = email/password account for the tenant.
- **Linking** connects the two. It is an **identity** action and stays on **People & team** (invites, link login, role templates).
- **Management hub** edits workforce fields and links to People & team when a login is needed.

### Employments and assignments

Create and **scoped edit** (e.g. status) on the hub. **Replace assignment** remains the supported way to change placement history without rewriting past rows.

### Structure (departments, teams, positions)

Editable at the **same scope** as the record. Names are **unique per scope** (departments/positions) or **per department** (teams), enforced in the database and API.

### Audit

All workforce mutations append to **tenant-wide** `audit_events`. Payload includes scope so business admins can filter in **Evidence & audit**.

### Time display

**Tenant setting** `display_time_zone` + label (default Nigeria / `Africa/Lagos`). Tables show local business time, not UTC. Session exposes the values; pre-0051 hosted DB falls back in API to Nigeria defaults.

**Workforce audit writes:** Use `bomi.record_workforce_audit(...)` (migration `0052`) after permission-checked workforce PATCH; only six whitelisted `action`/`object_type` pairs. **Access grants and admin promotion** use grant-table triggers (`record_organisation_change`), not the workforce function.

### Onboarding invites

Same **“What do the levels mean?”** component as Management, with the selected level highlighted.

## Implementation pointer

- Migration `0051_tenant_display_timezone_workforce_unique.sql`
- API: workforce PATCH + duplicate-name handling
- UI: editable scoped tables, audit scope column/filter, `TimeZoneProvider`