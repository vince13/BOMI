# BOMI temporary Auth email configuration

**Date:** 13 December 2026
**Status:** Prepared for owner action in the Supabase Dashboard. No Dashboard setting or credential has been changed by this work.
**Temporary application URL:** `https://bomi-murex.vercel.app`
**Permanent domain:** `bomi.com` (not yet acquired)

## 1. Current observed state

Read through the Supabase Auth settings endpoint on 13 December 2026:

| Setting              | Value                           | Action                                                                                  |
| -------------------- | ------------------------------- | --------------------------------------------------------------------------------------- |
| `mailer_autoconfirm` | `false`                         | Keep. Email confirmation is required.                                                   |
| `disable_signup`     | `false`                         | **Change to `true`.** Public Supabase sign-up is still open.                            |
| SMTP                 | Not exposed by the settings API | No custom SMTP is recorded in BOMI. The project is on Supabase's default email service. |
| API service role     | Present                         | Invites and recovery calls can be issued; delivery is not proven.                       |

No credentials are recorded in this document or the repository.

## 2. Required Supabase Dashboard settings

### Authentication → URL Configuration

| Setting           | Value                                                                               |
| ----------------- | ----------------------------------------------------------------------------------- |
| Site URL          | `https://bomi-murex.vercel.app`                                                     |
| Redirect URL      | `https://bomi-murex.vercel.app/auth/callback`                                       |
| Redirect URL      | `https://bomi-murex.vercel.app/auth/set-password`                                   |
| Redirect URL      | `https://bomi-murex.vercel.app/login`                                               |
| Local development | `http://localhost:3100/auth/callback` and `http://localhost:3100/auth/set-password` |

### Authentication → Providers → Email

- Turn **off** “Allow new users to sign up”.
- Keep email confirmations **on**.
- Administrator-issued invitations and password recovery continue to work with sign-up disabled.
- Verify with one test invite after saving.

### Authentication → Email Templates

| Template       | Subject                    | File                                                       |
| -------------- | -------------------------- | ---------------------------------------------------------- |
| Invite user    | `You are invited to BOMI`  | `docs/operations/email-templates/bomi-invite.html`         |
| Confirm signup | `Confirm your BOMI email`  | `docs/operations/email-templates/bomi-confirm-signup.html` |
| Reset password | `Reset your BOMI password` | `docs/operations/email-templates/bomi-recovery.html`       |

All templates use `{{ .ConfirmationURL }}`. Supabase substitutes the confirmation URL and applies the configured `redirect_to`, so the link reaches `/auth/callback` and then `/auth/set-password`.

The “Confirm signup” template matters because the explicit resend action falls back to Supabase's resend endpoint if the admin invite endpoint does not resend.

Branding:

- BOMI ink `#0e1a24`, paper `#f4f1ea`, copper `#c4622d`.
- “BOMI” and “Business Operations and Management Infrastructure”.
- “BOMI is a platform of TechMaloo Analytica Ltd.”
- Temporary monitored support address: `okposidigital@gmail.com`. Replace with a dedicated support address when one exists.

### Authentication → SMTP

For the temporary arrangement, leave the default Supabase email service enabled. Do not configure custom SMTP until the owner chooses a provider.

## 3. Default email service limits

Supabase documents the default service as **not for production**:

- It only delivers to email addresses that are members of the project's Supabase organization team. Other addresses fail with “Email address not authorized.”
- The default limit is currently **2 messages per hour**, the same on every plan, and can change without notice.
- There is no SLA for delivery or uptime.

Consequence: with the default service, BOMI can only send invitations or resets to addresses added to the Supabase team. That is acceptable for a controlled owner/team smoke test, not for inviting real staff. For real staff, either:

1. Add each recipient to the Supabase team for the test (temporary, not scalable), or
2. Configure custom SMTP before inviting real staff.

This temporary arrangement must not be treated as production-scale email infrastructure.

## 4. Password recovery

The login page now includes **Forgot password?**:

1. User enters their account email.
2. `POST /api/auth/customer/reset-password` calls Supabase `/auth/v1/recover` with `redirect_to=/auth/callback`.
3. Supabase sends the Reset password template.
4. The link reaches `/auth/callback`, verifies the token and forwards to `/auth/set-password`.
5. The user sets a new password.

The response is generic: “If that email belongs to an account, a password-reset link has been sent.” It does not reveal whether the account exists. Rate-limit errors are shown clearly.

## 5. Safe local testing completed

- Password-recovery helper tested with mocked Supabase responses (success, rate limit, provider error).
- Login page rendered with customer auth enabled and shows **Forgot password?**.
- `/auth/set-password` renders for both invitation and recovery copy.
- `/auth/callback` renders the invitation acceptance screen.
- Invalid reset email returns `400 validation_failed`.
- Invalid login returns `401 auth_failed`.
- Invalid invitation token returns `401 invite_invalid` with a generic message.
- Password completion without an invite cookie returns `401 invite_session_missing`.
- Invite/resend eligibility and audit tests pass.
- No production credentials were used for email delivery.

Positive email delivery and acceptance cannot be verified until the Dashboard settings are saved and a pre-authorized test inbox is used.

## 6. Required real-inbox verification after Dashboard changes

Use a test address that is a member of the Supabase organization team.

1. Confirm the three redirect URLs and Site URL are saved.
2. Confirm “Allow new users to sign up” is off.
3. Invite the test address from BOMI with a position and two permissions.
4. Confirm exactly one invitation email arrives with BOMI/TechMaloo branding and the support address.
5. Open the link; confirm `/auth/callback` verifies and forwards to `/auth/set-password`.
6. Set a password; sign in; confirm only permitted modules appear.
7. Use **Forgot password?**; confirm the recovery email arrives.
8. Reset the password; sign in with the new password.
9. Resend an unconfirmed invitation; confirm one email and no duplicate records.
10. Attempt resend on the now-confirmed account; confirm refusal.
11. Suspend the membership; confirm sign-in is denied on the next request.
12. Reactivate; confirm access returns.
13. Confirm audit events for invite, resend, membership and grants.
14. Record the actual send time and count to stay within 2 emails/hour.

## 7. Future migration to bomi.com and custom SMTP

When `bomi.com` is acquired:

1. Choose an SMTP provider (Resend, Postmark, SES, SendGrid, ZeptoMail or Brevo).
2. Configure SPF, DKIM and DMARC for the sending domain, for example `auth.bomi.com`.
3. Set the From address, for example `no-reply@auth.bomi.com`, and sender name `BOMI`.
4. Configure SMTP in Supabase Dashboard → Authentication → SMTP.
5. Raise the email rate limit only after the provider and reputation are verified.
6. Change Site URL to `https://app.bomi.com` (or the chosen host).
7. Add redirect URLs:
   - `https://app.bomi.com/auth/callback`
   - `https://app.bomi.com/auth/set-password`
   - `https://app.bomi.com/login`
8. Update `BOMI_PUBLIC_APP_URL` or `BOMI_PRODUCTION_PWA_URL` on the API service.
9. Update the template footer URL from `bomi-murex.vercel.app` to the permanent host.
10. Keep the same `/auth/callback` and `/auth/set-password` routes. No authentication redesign is required.

## 8. Owner actions

- [ ] Set `disable_signup=true`.
- [ ] Save Site URL and the three redirect URLs.
- [ ] Paste the three templates and subjects.
- [ ] Confirm the temporary support address, or supply a dedicated monitored address.
- [ ] Decide whether to add test recipients to the Supabase team or configure custom SMTP before real staff invitations.
- [ ] Run the local negative checks and then the real-inbox verification.
- [ ] Run the real-inbox verification above.
- [ ] Record the future custom SMTP provider and domain plan.
