# BOMI access management: completion and remaining work

**Date:** 13 December 2026
**Status:** Engineering implementation complete locally. Migrations `0025`, `0026` and `0027` are applied to hosted. Production code is **not** deployed with the new access capabilities yet.
**Production code:** `453d3f1`. **Local code:** `cf5c124` on `f03b2d1`, not pushed.

## 1. Executive summary

The invitation, position, role-template, permission, membership, assignment, role-visibility and permission-aware navigation capabilities are implemented and verified locally. The hosted database now has the three additive migrations required by the new code. The remaining work is deployment, Supabase/Auth configuration, a real-inbox end-to-end run, and a small set of hardening and product-depth items.

No production permissions, tenant access or authentication settings were changed without authorisation. No code was pushed or deployed.

## 2. What was already in `453d3f1`

- Invitation with legal name, scope, position or custom title, team, role template and multi-permission selection.
- Review-before-send.
- Server-side membership, workforce, employment, position, assignment and grant writes.
- Multi-permission batch grants routed to module grant tables.
- Permission-aware sidebar, direct-URL guard and dashboard filtering.
- Effective permissions as the authorisation source.

## 3. What was added

### Invitation and permissions

- Shared `shared.*` authority duties are excluded from assignable module permissions; the API returns `permission_not_assignable` instead of `Unknown permission`.
- Existing Auth users are linked without a second invitation email; existing member, employment and identical assignment are reused.
- The permission picker shows code, name, description and module grouping.
- Scope selectors explain every level and show the selected level's meaning.

### Membership suspension, revocation and reinstatement

- `0025` SECURITY DEFINER status function with self-change and last-admin guards.
- Audit trigger on `tenant_memberships`.
- Tenant-admin read policies on `tenant_memberships` and `user_accounts`; ordinary members still see only themselves.
- API and Access UI for Suspend, Revoke and Reactivate.
- Non-active memberships fail on the next API request; the app layout redirects to `/login?reason=session`.

### Assignment management

- `POST /workforce/assignments/:id/replace`.
- Old assignment becomes `ended`; new assignment is `active`; history is preserved.
- Old and new scope authority checked; department/team/position validated.
- Management hub form for changing an assignment.

### Role visibility

- `0026` nullable `employments.role_template_id`.
- People and Access show the applied role-template label.
- Metadata only; effective permissions remain authoritative.

### Password recovery and temporary email configuration

- The login page now has **Forgot password?** and `/api/auth/customer/reset-password` calls Supabase `/auth/v1/recover` with `redirect_to=/auth/callback`.
- Invitation, confirmation and reset templates are prepared with BOMI and TechMaloo branding at `docs/operations/email-templates/`.
- Temporary settings, default-email limits and the future custom-domain migration are documented in `BOMI-TEMPORARY-AUTH-EMAIL-CONFIG-001.md`.

### Resend invitation

- Membership directory distinguishes confirmed, pending and missing Auth users.
- Resend only for active, unconfirmed accounts with an email.
- Confirmed accounts are refused; suspended/revoked memberships are refused; expired invitations remain eligible.
- No duplicate Auth users, memberships, staff, employments, assignments or grants.
- Supabase admin invite first, supported resend fallback.
- `0027` audit function records `invite_resend` on `user_accounts`.

### Dashboard and reporting

- Users with `reporting.read` see a read-only financial overview from the existing operational-summary read model.
- No duplicate reporting system.
- Finance detail remains on `/finance` and requires `finance.read`.

## 4. Current invitation and access workflow

1. Admin opens People & logins → Invite a person.
2. Chooses name, email, scope, position or custom title, department/team, role template and permissions.
3. Reviews position, scope, role, modules and read/change/approve/admin summary.
4. Sends. The server resolves or invites the Auth user, writes membership, workforce, employment, position, assignment and grants.
5. Existing Auth user: no second invite; existing records reused.
6. Invitee accepts through `/auth/callback` → `/auth/set-password`.
7. Login shows only permitted modules; direct URL and API are independently enforced.
8. Admin can change permissions, assignment, role metadata, or suspend/revoke/reactivate membership.
9. Admin can resend an invitation only when the account is active and unconfirmed.

## 5. Membership behaviour

- `active`: normal access.
- `suspended`: API session resolution rejects the membership; app redirects to sign-in.
- `revoked`: same denial; explicit reactivation is required.
- Self-change is refused.
- The last active tenant access administrator is protected.
- Every status change is audited.
- Existing Supabase tokens are not revoked; BOMI API and RLS stop data access on the next request. If direct Supabase/PostgREST access is ever exposed, review token revocation separately.

## 6. Assignment behaviour

- Changing an assignment ends the old row and creates a new active row.
- Historical rows are not deleted or overwritten.
- Authority is checked at both old and new scopes.
- Department, team and position must exist at the new scope; a team must belong to the selected department.
- There is no assignment-history timeline UI yet; the data and audit trail are preserved.

## 7. Role visibility

- The role template applied at invitation is stored as metadata on the employment.
- People and Access display the label.
- Existing employments show no role.
- The label does not grant authority; effective permission rows do.
- There is no custom-role builder. Role templates remain code-defined starting bundles, and custom permission selection is the flexible path.

## 8. SMTP and Auth configuration: current state

Observed on 13 December 2026 through the Supabase Auth settings endpoint:

| Setting              | Value                           | Meaning                                                                                                                                                 |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mailer_autoconfirm` | `false`                         | Email confirmation is required.                                                                                                                         |
| `disable_signup`     | `false`                         | **Public Supabase sign-up is still enabled.** BOMI's `/register` is gone, but the Supabase sign-up endpoint remains reachable with the public anon key. |
| SMTP provider        | Not exposed by the settings API | No custom SMTP is recorded in BOMI env or the repository. Confirm in Supabase Dashboard → Authentication → SMTP.                                        |
| API service role     | Present                         | Admin invite/resolve calls work; this does not prove deliverability.                                                                                    |

Current interpretation: email is sent by **Supabase Auth**, not by BOMI. With no custom SMTP, the project is on Supabase's default service. That service only delivers to addresses in the Supabase organization team, is currently limited to **2 messages per hour**, has no delivery SLA, and is not production-scale.

Temporary preparation completed: BOMI invitation, confirmation and password-reset templates with BOMI and TechMaloo Analytica Ltd branding; support address `okposidigital@gmail.com`; current app URL `https://bomi-murex.vercel.app`. See `docs/operations/BOMI-TEMPORARY-AUTH-EMAIL-CONFIG-001.md`. The password-reset request UI and API were added because the login page previously had no recovery entry point.

Required decisions:

1. Set `disable_signup=true`. Admin invitations and password recovery still work; public self-registration stops. This is an auth setting change and has **not** been made.
2. Use the Supabase default sender for the first verification, or configure custom SMTP with a verified domain, SPF/DKIM/DMARC and a monitored reply-to.
3. Confirm the provider, sender domain and rate limit in the operations register.

## 9. Test evidence

| Check                       | Result                                                                           |
| --------------------------- | -------------------------------------------------------------------------------- |
| Jest                        | **193 passed, 28 skipped**                                                       |
| Typecheck                   | web and server pass                                                              |
| Production builds           | web and server pass                                                              |
| Membership disposable       | **15/15**                                                                        |
| Forms foundation disposable | **22/22**                                                                        |
| Internal forms HTTP         | **11/11**                                                                        |
| Assignment HTTP             | old `ended`, new `active`, audit written                                         |
| Membership HTTP             | suspend/reactivate, self refusal, tenant-admin list includes suspended members   |
| Resend HTTP (Supabase stub) | pending `201`; confirmed `409`; suspended `400`; counts unchanged; 1 audit event |
| Hosted postflight           | function, trigger, policies, column, EXECUTE and resend audit PASS               |
| Hosted read-only preflight  | PASS; write smokes skipped by design                                             |

## 10. Migrations

| Migration                            | Purpose                                                               | Status                  |
| ------------------------------------ | --------------------------------------------------------------------- | ----------------------- |
| `0024_forms_foundation.sql`          | Forms schema                                                          | Applied earlier         |
| `0025_membership_status_control.sql` | Membership status function, audit trigger, tenant-admin read policies | **Applied 13 Dec 2026** |
| `0026_employment_role_template.sql`  | Nullable role-template metadata                                       | **Applied 13 Dec 2026** |
| `0027_invitation_resend_audit.sql`   | Resend audit function                                                 | **Applied 13 Dec 2026** |

Backup: `.local/backups/bomi-staging-pre-access-closeout-20261213.dump` (1.95 MB, 175 table-data entries).
Postflight: `scripts/database/apply-access-closeout-0025-0027.mjs`.
Data counts before and after: memberships 13, access grants 12, workforce grants 12, employments 1, assignments 0, audit events 412. No data rows changed.
Existing employment role metadata: 1 row, 0 assigned, as expected.

The hosted schema is ahead of deployed code. The new objects are additive and the old production code remains compatible.

## 11. What remains

### P0: required before real invitations

1. **Deploy the code.** Push `f03b2d1` and `cf5c124`, then deploy Vercel/Render. Until then, production still runs `453d3f1`, which lacks the shared-duty fix, existing-email reuse, membership control, assignment changes, role labels and resend.
2. **Supabase Auth configuration.**
   - Set `disable_signup=true`.
   - Add redirect URLs: `https://bomi-murex.vercel.app/auth/callback`, `/auth/set-password`, `/login`.
   - Confirm Site URL.
3. **SMTP and templates.** The default sender is acceptable for a controlled team smoke test only: it sends only to Supabase team addresses at 2 messages/hour. Paste the prepared templates and decide whether to add test recipients to the team or configure custom SMTP before real staff invitations.
4. **Disable public signup.** Set `disable_signup=true`; admin invitations and recovery still work.
5. **Real-inbox E2E.** Run the 19-step procedure in `docs/operations/BOMI-HOSTED-INVITATION-READINESS-001.md`.
6. **Confirm the resend template.** If the `/invite` call falls back to `/resend`, the confirmation template must point to `/auth/callback`.

### P1: hardening and depth

6. **Hosted persona verification:** chairman read-only finance, operations manager, accountant, supervisor, no-access user, revoked user, suspended user, assignment change, resend confirmed/unconfirmed/expired.
7. **Strict 403 for unscoped module list reads.** Currently RLS filters rows; some list endpoints return empty rather than a denial.
8. **Assignment history UI.** Data and audit exist; no timeline screen.
9. **Resend audit of refused attempts.** Successful resends are audited; confirmed/suspended refusals are not.
10. **Auth token revocation.** BOMI denies API access immediately; Supabase tokens are not revoked. Review if direct PostgREST access is exposed.
11. **Authenticated D Sams PWA tests** remain blocked on the customer test password; the hosted invite E2E is blocked on SMTP/redirect configuration.

### P2: product depth

12. **Forms Phase 1 financial linkage.** Approved forms are not yet creating procurement/finance canonical records.
13. **Forms Phase 2–4** (cash/sales, stock/production, HR/operations).
14. **Executive dashboard depth.** The dashboard uses the existing summary; it does not add new financial charts or chairman-specific views.
15. **Custom role definitions.** Role templates remain code-defined; custom permission selection is the flexible path.

### Open residuals

- R9 and RES-1–8 remain open.
- `authority_limits.enforcement=not_enforced`.
- Supabase Free has no PITR; manual backups only; paired restore drill remains deferred (M3-O-09/M3-O-10).
- 25 pre-existing repository lint errors remain outside this slice.

## 12. Registers updated

- `BOMI-MIGRATION-REGISTER-001.md`: 0025/0026/0027 applied with backup and verification.
- `deferred-scope-register.md`: membership, assignment, role and resend implemented; SMTP, signup, code deploy and strict 403 open.
- `BOMI-MVP-LAUNCH-TRACKER-001.md`: migrations applied; resend and close-out recorded.
- `approval-register.md`: owner-authorised migrations and local engineering status.
- `implementation-register.md`: addendum updated.
- `BOMI-ACCESS-INVITATION-ASSESSMENT-001.md`: close-out and applied status.
- `BOMI-HOSTED-INVITATION-READINESS-001.md`: SMTP/Auth observed state and 19-step procedure.
- `BOMI-TEMPORARY-AUTH-EMAIL-CONFIG-001.md`: exact temporary settings, templates, limits and future migration.
- `docs/operations/email-templates/`: BOMI invitation, confirmation and recovery HTML.

## 13. Git status

- `origin/main`: `453d3f1`.
- Code commits: `cf5c124` (resend invitation) and a subsequent local commit for password recovery, temporary email templates and this report. A documentation/register commit follows.
- `f03b2d1` contains the accepted `13e793c` corrections plus the access close-out.
- `cf5c124` adds resend invitation.
- Working tree: clean.
- No push, no deploy.
- Backup branch: `backup/local-pre-closeout` at `e638534`.

## 14. Readiness statement

The engineering work is complete enough for hosted verification. The hosted database is ready. The remaining blockers are owner-authorised deployment and Supabase/Auth configuration, not application code.
