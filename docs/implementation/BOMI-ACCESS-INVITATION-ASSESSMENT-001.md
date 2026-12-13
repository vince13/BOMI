# BOMI - access, invitation and personalised workspace

**Date:** 13 December 2026
**Status:** Implemented locally. No commit, push, deploy or hosted SQL has been performed for this slice.
**Scope:** Connect invitation, position, role templates, permissions, navigation and dashboard using the existing BOMI architecture.

## 1. Original state

Already present and working before this slice:

| Capability       | Implementation                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| Identity         | Supabase Auth; `/login`, `/auth/callback`, `/auth/set-password`                                  |
| Session          | Access + refresh cookies; DB-backed session context                                              |
| Membership       | `user_accounts`, `tenant_memberships`; provisioning via `bomi.provision_tenant_login_membership` |
| Tenant isolation | `bomi.current_tenant_id()`, RLS/FORCE on all grant and business tables                           |
| Invitation       | Supabase invite / resolve existing auth user; active tenant membership                           |
| Workforce        | `workforce_members`, `employments`, `assignments`, `positions`, `departments`, `teams`           |
| Roles            | Code-defined role templates applied idempotently to the correct module grant tables              |
| Permissions      | 76 catalogue codes across 13 grant tables; effective-permission union                            |
| Grant admin      | Grouped grants per user; multi-permission batch grant; revoke; scoped delegation                 |
| Audit            | Append-only `audit_events`, written by database triggers                                         |
| Forms            | Controlled business documents with approval, public links and evidence                           |

The architecture already separates **position** (workforce), **role template** (starting bundle), **permission grant** (authority) and **scope** (where it applies). No parallel permission model was needed.

## 2. Gaps found

1. The visible invitation form collected only an email. It did not collect a legal name, position, team, role or permissions.
2. A richer server flow existed (`/workforce/staff-onboarding`) but created only a workforce member and employment. It did not create a position or assignment and could optionally apply a role template.
3. The sidebar was static. Users saw every module, including modules they could not read.
4. The dashboard showed fixed quick links and metrics, then reported "Unavailable" when data was refused.
5. Direct URL access to a module was not filtered in the UI; data pages relied on API/RLS failure after the click.
6. The access page could grant permissions but did not show the person's position.
7. Role templates are fixed bundles in code. They are good starting points but cannot represent every business role.
8. Membership suspension and assignment replacement have no API/UI. They need new controlled writes and are not part of this slice.
9. Hosted end-to-end invitation acceptance remains blocked on the Supabase redirect allow-list, SMTP and a real inbox.

## 3. Components reused

- Supabase invite and membership provisioning.
- Existing workforce tables and recording services.
- Existing role templates and `applyRoleTemplate`.
- Existing grant tables, RLS, effective-permission resolver and audit triggers.
- Existing batch grant planner and idempotent insert.
- Existing Access & permissions grouped table and revoke action.
- Existing dashboard, reporting, workflow, finance and industry pages.

## 4. Backend changes

- `staffOnboardingSchema` now accepts:
  - `positionId` or `positionTitle` + optional `positionResponsibility`
  - `departmentId`, `teamId`
  - `roleTemplateId` and `permissionCodes[]`
- `onboardStaffMember` now:
  1. validates scope membership, position, department and team before sending the external invite;
  2. validates the role template and plans every permission before the invite;
  3. checks `workforce.manage_employment`, `access.manage_grants` and (for custom positions) `workforce.manage_structure`;
  4. invites or links the login, creates the member and employment;
  5. creates or reuses a position, then an active assignment;
  6. applies the role template, then the selected permissions, idempotently;
  7. returns invited/linked status, position, assignment and grant counts.
- No new endpoint for the invitation; the existing `/api/v1/workforce/staff-onboarding` was extended.
- No new permission codes and no new grant table.
- `GET /api/v1/organisation/permissions` now returns `name`, `description` and `duty_scope` for understandable choices.

## 5. Frontend and invitation experience

- `InvitePersonForm` replaces the bare email invite on People & logins.
- Configure step: name, email, scope, position (existing or custom), department, team, business role template, and a searchable multi-select of permissions.
- Review step: name, email, position, scope, department, team, template, selected permission count, modules, and a breakdown into read-only, create/change, approve/review and administrative authority.
- The administrator can go back and correct before sending.
- The send action writes membership, workforce, position, assignment and grants server-side; it does not store permissions as invitation metadata.
- The People directory now shows each person's current position.

## 6. How position, role and permissions work together

| Concept       | Storage                              | Meaning                                        |
| ------------- | ------------------------------------ | ---------------------------------------------- |
| Position      | `positions` + `assignments`          | The person's organisational role and placement |
| Role template | Code-defined bundle                  | A convenience starting point, not enforcement  |
| Permission    | Rows in module-specific grant tables | The actual authority checked by API and RLS    |
| Scope         | `scope_type` + `scope_id`            | The exact node where a grant applies           |

Two managers can share a position name and hold different permissions. No job title auto-grants authority. Role templates apply grants; they do not bypass checks.

## 7. Permission-aware navigation and dashboard

- New `nav-access.ts` maps each module prefix to the permission codes that grant access.
- `loadAppFrameContext` loads the actor's effective grants on every app request.
- The sidebar is filtered before render; empty groups disappear.
- Direct URL navigation to a non-permitted module shows an "Access restricted" panel instead of the module. API/RLS remains the security boundary.
- The dashboard shows only permitted quick links, metrics and tables. "Your access" summarises read grants, action grants and the modules the user can open.
- Access & permissions requires tenant-scope `access.manage_grants`; business-scope administrators do not see a page that would immediately redirect them.

## 8. Permission changes and revocation

- Effective permissions are read from the database on every request. There is no server-side or long-lived permission cache.
- Revoking a grant removes it from the union on the next API request and the next page render.
- The UI refreshes after grant changes. Other signed-in users see the change on their next navigation or reload.
- Direct API requests are still checked by API guards, exact-scope permission checks and RLS. Hiding navigation is not treated as security.

## 9. Migrations

**No migration was introduced.** The slice reuses `positions`, `assignments`, `workforce_members`, `employments`, the 13 permission grant tables, `tenant_memberships` and `audit_events`.

## 10. Security and tenant isolation

- All reads and writes run inside the existing authorised DB session.
- Position, department and team IDs are checked against the selected scope and tenant.
- Role templates and permission plans are validated before the external invitation is sent.
- Self-grant is refused by the existing service.
- Grant writes require `access.manage_grants` at the resolved scope.
- RLS remains enforced; the client guard is not a substitute.
- Existing cross-tenant, no-member and direct-API suites still run.

## 11. Automated tests

- 177 Jest tests pass, 28 skipped.
- New tests:
  - `tests/nav-access.spec.ts` - module visibility, most-specific path, tenant-only access admin.
  - `tests/permission-summary.spec.ts` - read/change/approve/admin review categories.
  - `tests/invite-schema.spec.ts` - invitation payload fields and validation.
  - `tests/custom-grants.spec.ts` - routing to module grant tables, tenant rules, workforce anchor.
  - `tests/access-grants.spec.ts`, `tests/directory-rows.spec.ts` - grouping and label rules.
- Local browser checks:
  - `/finance` for a user without `finance.read` shows "Access restricted".
  - Sidebar hides Finance, Inventory, Reporting and Evidence for that user.
  - People page renders the invitation form, position picker and permission search.
  - Dashboard shows only Management, Workflow and Forms quick links for that user.
- Disposable database suites:
  - forms foundation 22/22 with HTTP.
  - internal HTTP create/share/fill/approve 11/11.
  - custom grant batch insert/skip/refusal verified over HTTP.

## 12. Build and verification

- `pnpm -r typecheck`: pass.
- `pnpm --filter @bomi/server build`: pass.
- `pnpm --filter @bomi/web build`: pass.
- `pnpm exec jest --runInBand`: 177 passed, 28 skipped.
- Not deployed. Hosted SQL unchanged.

## 13. Files changed

Key files:

- `apps/server/src/modules/workforce/application/staff-onboarding.ts`
- `packages/validation/src/core-api.ts`
- `apps/server/src/api/organisation.controller.ts`
- `apps/web/src/components/InvitePersonForm.tsx`
- `apps/web/src/components/PermissionPicker.tsx`
- `apps/web/src/components/AccessGrantForm.tsx`
- `apps/web/src/lib/nav-access.ts`
- `apps/web/src/lib/app-session.server.ts`
- `apps/web/src/components/app-frame/AppFrame.tsx`
- `apps/web/src/components/app-frame/AppFrameClient.tsx`
- `apps/web/src/app/(app)/layout.tsx`
- `apps/web/src/app/(app)/page.tsx`
- `apps/web/src/app/(app)/management/people/page.tsx`
- `apps/web/src/app/(app)/management/access/page.tsx`
- `apps/web/src/components/AccessGrantsTable.tsx`
- `apps/web/src/lib/permission-summary.ts`
- `tests/nav-access.spec.ts`, `tests/permission-summary.spec.ts`, `tests/invite-schema.spec.ts`, `tests/custom-grants.spec.ts`

## 14. Remaining limitations and owner decisions

1. **Hosted invitation acceptance** still requires the Supabase redirect allow-list, SMTP decision and a real inbox. The local server flow cannot send a real invite.
2. **Membership suspension** has no API or UI. `bomi_app` has SELECT-only on `tenant_memberships`; a SECURITY DEFINER function and migration would be required. Owner decision needed.
3. **Assignment replacement** has no PATCH endpoint. A position change currently needs an ended assignment plus a new assignment; the UI does not yet wrap that in one action.
4. **Role persistence:** the selected role template is applied as grants but not stored as a role label. The effective permissions remain the source of truth. If the business wants a visible "current role" field, a small migration would be required.
5. **Permission-aware dashboard** filters existing content and links; it does not add new executive finance charts for a chairman. The Reporting page remains the financial detail surface.
6. **Direct API list endpoints** without an explicit scope return only RLS-visible rows. Write endpoints and scoped reads reject exact-scope failures. A stricter 403 for every unscoped list read would be a separate hardening decision.
7. **No production authorisation:** this slice is local only. The next step is owner review, commit authorisation and a controlled release.
