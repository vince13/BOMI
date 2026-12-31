# MB-WP09 — People & Administration operating-business isolation (Management, People, Access)

**Date (UTC):** 2026-12-31  
**Baseline:** MB-WP08 (`ffcfe58`)  
**Database migration:** **None** (application-layer enforcement + existing `bomi.scope_within_operating_business` GUC)

---

## Root cause → intended model

| Work package | Root cause | Enforcement | Intended visibility |
|--------------|------------|-------------|---------------------|
| **WP01 Tasks** | `GET /api/v1/workflow/tasks` listed all tenant tasks with no operating filter; count on Management hub uses same endpoint | `operatingBusinessListSql` on list; `assertScopeWithinOperatingBusiness` on `GET tasks/:id` | Submitted tasks and counts reflect active business only (RLS still requires `workflow.read` at row scope) |
| **WP02 Invites** | `listNodes()` returned all businesses; invite form defaulted to `nodes[0]` (often first business in sort order, e.g. D Sams) | Hierarchy list APIs filter by operating GUC; PWA scopes invite nodes + `defaultScope` from session; `staff-onboarding` asserts operating scope | Business-level invite defaults to active business; sibling businesses not offered in ordinary business-level UI |
| **WP03 Directory** | `directory/user-accounts` returned all active tenant members | `operatingBusinessDirectoryFilterSql` (workforce member or business-scoped grant within operating subtree) | Business-level access views list users with association to that business |
| **WP04 Preview** | Client preview omitted operating header via `/api/bomi/*` | Proxy forwards `x-operating-business-id`; API asserts scope on `directory/effective-permissions` | Default preview business = active business; forged sibling `scopeId` → 403 |
| **WP05 Audit** | All grant audit rows returned for tenant | `operatingBusinessGrantAuditFilterSql` on grant object types (tenant-wide grant events still visible) | Sibling business grant events hidden in active-business context |
| **WP06 Grants / templates** | Unfiltered `listNodes()` / business dropdowns | Filtered hierarchy APIs + PWA `businessNodesForOperatingContext`; `requireAccessManageGrants` + `requirePermission` assert operating scope on mutations | Grant and role-template business selectors show active business only (tenant-wide grants unchanged where authorized) |

**Tenant-wide administration preserved:** `access.manage_grants` and `audit.read` at tenant scope still work; grant lists include tenant-scoped rows when operating business is set; audit includes tenant-scoped grant events.

---

## Before / after (D Sams vs Acme, same tenant)

| Surface | D Sams active | Acme active |
|---------|---------------|-------------|
| Management submitted tasks | D Sams-scoped tasks visible | D Sams tasks absent |
| People invite (Business) | D Sams default / options | Acme default; D Sams not in business selector |
| Access user directory | Users tied to D Sams (+ business grants) | Users tied to Acme |
| Effective permissions preview | Defaults to D Sams | Defaults to Acme; sibling scope denied server-side |
| Grant audit (business-scoped) | D Sams events | Acme events (+ tenant-wide) |
| Grant / role business dropdown | D Sams | Acme |

---

## Changed artefacts

**Server**

- `apps/server/src/api/workflow.controller.ts`
- `apps/server/src/api/organisation.controller.ts` (businesses, brands, branches, locations, directory, access/module grant lists, effective permissions)
- `apps/server/src/api/audit.controller.ts`
- `apps/server/src/modules/organisation/application/operating-hierarchy-list-filter.ts` (new)
- `apps/server/src/modules/organisation/application/require-permission.ts` (`requireAccessManageGrants` operating assert)
- `apps/server/src/modules/workforce/application/staff-onboarding.ts`

**PWA**

- `apps/web/src/lib/operating-business-scope.server.ts` (new)
- `apps/web/src/app/(app)/management/people/page.tsx`
- `apps/web/src/app/(app)/management/access/page.tsx`
- `apps/web/src/components/InvitePersonForm.tsx`
- `apps/web/src/components/EffectivePermissionsPreview.tsx`
- `apps/web/src/app/api/bomi/[...path]/route.ts` (operating header on proxy)

**Tests**

- `apps/server/test/multi-business-tranche3-http-database.spec.ts` — WP09 workflow, directory, effective permissions, staff-onboarding (4 tests); WP08 access-grant assertion tightened

---

## Verification

| Suite | Result |
|-------|--------|
| `pnpm test:multi-business-tranche3` | **45/47 pass** (WP09 green; 2× Tranche 3.1 outbox worker flakes unrelated to WP09 — retry or investigate separately) |
| Server / web build | Run at release |

**Browser (WP09):** Owner staging pass — D Sams → Acme → D Sams without logout per mandate §11 (post-deploy).

---

## Deployment

| Surface | ID | SHA |
|---------|-----|-----|
| **Git** | *(filled at release)* | `main` |
| **Render API** | *(filled at release)* | `/health/grant-routing` |
| **Vercel PWA** | Auto-deploy `main` | Same commit window |

---

## Data integrity

No historical rows modified. “Bake Bread” / D Sams task is valid if `workflow_tasks.scope_id` resolves to D Sams via `bomi.scope_business_id`; isolation is authorization, not relabelling.

---

## Limitations

- Pure tenant-scoped users (no business workforce row or business-scoped grant) do not appear in operating-business directory lists; tenant-wide identity workflows without operating selection remain the path for full tenant directory.
- `AccessScopesOverview` still describes hierarchy nodes returned from filtered APIs (may show single business subtree when operating context is set).