# BOMI hosted invitation readiness

**Date:** 13 December 2026
**Status:** Local engineering complete. Hosted configuration and SQL are **not** changed. No credentials are recorded here.

## 1. Current local flow

| Step               | Route / component                                                            | Behaviour                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Invite             | `/management/people` → `InvitePersonForm`                                    | Name, email, scope, position, team, role template and permissions; review before send                                                    |
| API                | `POST /api/v1/workforce/staff-onboarding`                                    | Validates scope and grants, resolves or invites the Auth user, writes membership, workforce, employment, position, assignment and grants |
| Existing Auth user | Supabase Admin API lookup                                                    | No second invitation email; the existing login is linked                                                                                 |
| Invitation email   | Supabase Auth `invite`                                                       | Redirects to `/auth/callback`                                                                                                            |
| Acceptance         | `/auth/callback`                                                             | Reads the access token fragment, verifies it, stores a short-lived invite cookie                                                         |
| Password           | `/auth/set-password`                                                         | Sets the password through the verified invite token                                                                                      |
| Sign in            | `/login`                                                                     | Customer sign-in; operator mode is gated                                                                                                 |
| Recovery           | `/login` → Supabase recovery email → `/auth/callback` → `/auth/set-password` | Same token bridge                                                                                                                        |

## 2. Supabase URL configuration

Set in Supabase Dashboard → Authentication → URL Configuration.

| Setting             | Value                                                                               |
| ------------------- | ----------------------------------------------------------------------------------- |
| Site URL            | `https://<production-pwa-host>`                                                     |
| Redirect allow-list | `https://<production-pwa-host>/auth/callback`                                       |
| Redirect allow-list | `https://<production-pwa-host>/auth/set-password`                                   |
| Redirect allow-list | `https://<production-pwa-host>/login`                                               |
| Local development   | `http://localhost:3100/auth/callback` and `http://localhost:3100/auth/set-password` |

The API sends `redirect_to` from `BOMI_PUBLIC_APP_URL` or `BOMI_PRODUCTION_PWA_URL`, appending `/auth/callback`. If neither variable is set, Supabase uses the Site URL. A missing allow-list entry produces a redirect error, not an application error.

## 3. Email templates and confirmation

- Invite template must use the Supabase confirmation URL so the access token reaches `/auth/callback`.
- Recovery template must use the same confirmation URL; BOMI handles recovery and invitation through the same password screen.
- Email confirmation should remain enabled.
- Do not enable public sign-up. Invitations are administrator-created; the public registration route is removed.
- The invite email is the only delivery path for a new login. An existing Auth user receives no second invite.

## 4. SMTP and Auth settings: current state (13 December 2026)

Observed through the Supabase Auth settings endpoint:

| Setting              | Value                           | Meaning                                                                                                                                                              |
| -------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mailer_autoconfirm` | `false`                         | Email confirmation is required. Good for invitations.                                                                                                                |
| `disable_signup`     | `false`                         | **Public Supabase sign-up is still enabled.** BOMI's `/register` page is removed, but the Supabase Auth sign-up endpoint remains reachable with the public anon key. |
| SMTP provider        | Not exposed by the settings API | No custom SMTP is configured in BOMI environment variables or the repository. Confirm the provider in Supabase Dashboard → Authentication → SMTP.                    |
| API service role     | Present                         | Invite/resolve calls work; this does not prove deliverability.                                                                                                       |

Current interpretation: email is sent by **Supabase Auth**, not by BOMI. With no recorded custom SMTP, the project is on Supabase's default service. That service only delivers to addresses in the Supabase organization team, is currently limited to **2 messages per hour**, has no delivery SLA, and is not production-scale. See `BOMI-TEMPORARY-AUTH-EMAIL-CONFIG-001.md` for the temporary configuration and templates.

Required owner decisions:

1. Set `disable_signup=true` in Supabase Auth. Admin invitations and password recovery continue to work; public self-registration stops. This is an auth setting change and has **not** been made.
2. Use the Supabase default sender for the first verification, or configure custom SMTP (for example Resend, Postmark, SES) with a verified sending domain, SPF/DKIM/DMARC and a monitored reply-to address.
3. Confirm the provider, sender domain and rate limit in the operations register.

Recommended: custom SMTP and `disable_signup=true` before inviting real staff.

## 5. Environment variables

API service:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server only; never expose to the PWA)
- `SUPABASE_JWT_ISSUER`
- `SUPABASE_JWT_AUDIENCE`
- `SUPABASE_JWT_SECRET` or `SUPABASE_JWKS_URL`
- `BOMI_PUBLIC_APP_URL` or `BOMI_PRODUCTION_PWA_URL`
- `DATABASE_URL` / `DATABASE_URL_APP`

PWA:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `BOMI_API_URL`

Do not record secret values in documentation or Git.

## 6. End-to-end verification with a real test inbox

Use a dedicated test inbox and a non-production tenant.

1. Confirm the Supabase URL allow-list contains the production callback and set-password URLs.
2. Invite a new test address with a legal name, position, business scope, role template and two permissions (one read, one write).
3. Confirm exactly one invitation email arrives.
4. Open the link; confirm `/auth/callback` verifies and forwards to `/auth/set-password`.
5. Set a password; confirm `/login` accepts it.
6. Confirm the sidebar shows only permitted modules; open one permitted and one hidden URL.
7. Confirm read-only permissions do not show create/edit controls.
8. Confirm a hidden module URL shows "Access restricted" and its API request is refused.
9. Invite the same address again with a changed position or permission.
10. Confirm no second invitation email is sent, the existing staff/employment/assignment records are reused, and only new grants are inserted.
11. Suspend the membership from Access & permissions; confirm the next navigation redirects to sign-in and the API refuses the session.
12. Reactivate; confirm sign-in and access return.
13. Change the assignment from the Management hub; confirm the old assignment is `ended` and the new one is `active`.
14. Trigger a password reset; confirm the recovery email uses the same callback and the password can be reset.
15. Attempt a cross-tenant URL or API request; confirm denial.
16. Confirm audit events exist for the invitation, grants, membership status, assignment change and resend.
17. Resend an unconfirmed invitation; confirm one email and no duplicate records.
18. Resend a confirmed account; confirm refusal and no email.
19. Resend a suspended membership; confirm refusal until reactivation.

## 7. Existing email behaviour

- Existing Auth user: no second invite during the normal invite action; link and reuse.
- Existing active member and staff record: reuse member, employment at the same scope, and an identical active assignment.
- Archived staff record: refuse with a reactivation instruction.
- Confirmed Auth user: shown as "Email confirmed"; the explicit resend action is refused.
- Unconfirmed Auth user: shown as "Invitation pending"; an authorised administrator can use **Resend invitation**.
- Expired invitation: still unconfirmed, so resend is allowed.
- Already accepted: confirmed, so resend is refused; use password reset.
- Resend never changes membership, staff, employment, assignment or permission rows. It writes an `invite_resend` audit event through `0027`.
- Resend tries the Supabase admin invite endpoint first, then the supported resend endpoint. The confirmation/invite template must point to `/auth/callback`.
- Password recovery: the login page has **Forgot password?**, which calls `/api/auth/customer/reset-password` and Supabase `/auth/v1/recover`. The Reset password template must point to `/auth/callback`.
- If the Auth user is missing, the UI shows "No Auth user" and does not offer resend.

## 8. Owner decisions

1. Approve custom SMTP or accept the default sender for the first verification.
2. Confirm `https://bomi-murex.vercel.app` is the final production host and add the three redirect URLs.
3. Authorise `0025` and `0026` hosted SQL before deploying the code that uses them.
4. Decide whether a resend-invitation action is required for unconfirmed existing users.
