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

## 5a. Follow-up: shared duties and already-invited emails

**`Unknown permission: shared.approve_payment`.** The catalogue contains five `shared.*` duties (`manage_organisation`, `grant_module_access`, `delegate_authority`, `record_receipt`, `approve_payment`). They are authority/duty labels, not rows in a module grant table. The permission picker offered them because the catalogue endpoint returned every code, but `grantTableForPermissionCode` has no mapping, so the invitation plan refused the request.

Fixed:

- The catalogue endpoint now returns `grantable` for each code.
- The permission picker hides non-grantable duties and states that they are catalogue duties, not module grants.
- The API returns `permission_not_assignable` with a clear message instead of `Unknown permission`.
- Role templates were unaffected because none contain `shared.*` codes.

**An email that already has an invitation.** The invitation now behaves idempotently:

- Supabase is checked for an existing Auth user before an invite is sent. If one exists, **no second invitation email is sent**; the existing login is linked to the tenant.
- Membership provisioning remains idempotent.
- An existing active workforce member is reused instead of creating a duplicate.
- An active employment at the same scope is reused; otherwise a new employment is created.
- An identical active assignment is reused; a different assignment is added.
- Permissions are idempotent: existing active grants are reported as skipped.
- The review/send result tells the administrator that no new email was sent and which records were reused.
- An archived staff record is refused with a clear message to reactivate it first.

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
2. **Membership suspension/revocation:** implemented locally in `0025` with an audited SECURITY DEFINER function, self/last-admin guards and tenant-admin read policies. Hosted SQL is **applied** (13 Dec 2026).
3. **Assignment replacement:** implemented locally as `POST /workforce/assignments/:id/replace`; the old row becomes `ended`, the new row is `active`, and the Management hub has a change form. No migration.
4. **Role visibility:** implemented locally in `0026` as nullable `employments.role_template_id`; People and Access show the label. Effective permissions remain authoritative. Hosted SQL is **applied** (13 Dec 2026).
5. **Permission-aware dashboard** filters existing content and links; it does not add new executive finance charts for a chairman. The Reporting page remains the financial detail surface.
6. **Direct API list endpoints** without an explicit scope return only RLS-visible rows. Write endpoints and scoped reads reject exact-scope failures. A stricter 403 for every unscoped list read would be a separate hardening decision.
7. **Deployment:** migrations `0025`/`0026`/`0027` were owner-authorised and applied to hosted on 13 Dec 2026. The code is still local and not deployed; the next step is a controlled code release and hosted verification.

## 15. Close-out: membership, assignments, roles, dashboard

### Membership suspension, revocation and reinstatement

`0025_membership_status_control.sql` adds:

- `bomi.set_tenant_membership_status(target_user, status)` as SECURITY DEFINER.
- Tenant `access.manage_grants` requirement.
- Refusal of self-change and the last active tenant access administrator.
- Status validation (`active`, `suspended`, `revoked`).
- An `AFTER UPDATE` audit trigger on `tenant_memberships`.
- Tenant-admin SELECT policies on `tenant_memberships` and `user_accounts`; ordinary members still see only themselves.

API: `GET /organisation/directory/memberships` and `PATCH /organisation/directory/memberships/:userAccountId`.
UI: Access & permissions → Membership status. Suspend, revoke, reactivate.

Sessions: `openAuthorisedSession` already rejects non-active memberships on every request. The app layout now redirects to `/login?reason=session` when the session cannot be verified, so a suspended user is not left inside the shell.

Disposable proof: `scripts/database/membership-status-disposable-test.mjs` 15/15, including admin/self read policies, suspend/reactivate/revoke, self refusal, non-admin refusal, last-admin context, audit actor and inactive-membership exclusion.

Postflight: `scripts/database/apply-access-closeout-0025-0027.mjs` applies both migrations only with `HOSTED_EXECUTION_APPROVED=1`; `FORMS_VERIFY_ONLY=1` checks the function, audit trigger, both policies, the nullable column and `bomi_app` EXECUTE. It has been run in verify-only mode against the disposable fixture and the hosted database after application.

### Assignment replacement

`POST /api/v1/workforce/assignments/:id/replace`:

- Requires `workforce.manage_employment` at the old and new scopes.
- Validates department, team and position at the new scope, and team/department consistency.
- Sets the old assignment to `ended` and inserts a new `active` assignment.
- Preserves the old row and its audit trail.

UI: Management hub → Assignment changes. Verified over HTTP on the disposable fixture: old assignment `ended`, new assignment `active`, two assignment audit rows.

### Role visibility

`0026_employment_role_template.sql` adds nullable `employments.role_template_id`. It is metadata only; it grants nothing. The invitation stores the applied template; People and Access display the label. Existing rows render as not recorded. Effective permission rows remain authoritative.

### Dashboard financial summary

When the user has `reporting.read`, the dashboard calls the existing Workstream C operational summary for the first business over the last 30 days and shows read-only invoiced, payments and invoice-count metrics. It does not create a second reporting system. Finance detail remains on `/finance` and requires `finance.read`; the summary metrics themselves return `unavailable` if the user lacks finance read.

### Explicit resend for unconfirmed Auth users

- The membership directory now distinguishes **Email confirmed**, **Invitation pending** and **No Auth user**.
- `POST /organisation/directory/memberships/:userAccountId/resend-invite` is limited to tenant access administrators.
- Eligibility: active membership, existing Auth user, email present, `email_confirmed_at` empty. Confirmed accounts are refused; expired invitations remain eligible.
- Resend tries the Supabase admin invite endpoint, then the supported resend endpoint. It does not create Auth users, memberships, staff, employments, assignments or permissions.
- `0027_invitation_resend_audit.sql` records `invite_resend` on `user_accounts` before the external send. The action is auditable even if the send later fails.
- UI: Membership status shows the confirmation state and a Resend button only for active, unconfirmed accounts with an email.
- Tests: eligibility helper 6 cases (recent, expired, confirmed, suspended, revoked, missing user), resend audit function and admin refusal in the disposable suite.

### Hosted readiness

`docs/operations/BOMI-HOSTED-INVITATION-READINESS-001.md` records the exact Supabase redirect allow-list, email template behaviour, SMTP decision, environment variables and a 16-step real-inbox verification procedure.

### Additional tests and results

- Membership disposable: 12/12.
- Forms foundation: 22/22.
- Internal forms HTTP: 11/11.
- Full Jest: 193 passed, 28 skipped.
- Assignment HTTP: old ended, new active, audit written.
- Membership HTTP: list includes all active members for a tenant admin; self-change returns `membership_self_change`; suspend/reactivate works.
- Typecheck, web build and server build pass.
