# BOMI-IMPL-002

Status: **accepted 30 November 2026**.

The owner accepted the package in the implementation session. The closure report’s recommendation stays as written. Acceptance does not record a GitHub Actions run of the remediation commit.

Objective: verify a Supabase-shaped access token and open one database transaction as `bomi_app`.

The verifier accepts HS256 signed with the server JWT secret. It requires a UUID `sub`, a future `exp`, a configured issuer, and a configured audience. `aud` may be that string or an array containing it. `nbf`, when present, must not be in the future. Missing secret, issuer, or audience returns `identity_not_configured`. Asymmetric Supabase signing keys are not implemented.

`openAuthorisedSession` refuses a superuser or `BYPASSRLS` session user. It maps the subject with `bomi.user_account_for_subject`, sets the actor and the selected tenant with transaction-local `set_config`, and runs protected work on that same connection before `COMMIT`. The connection is cleared before it returns to a pool. A disabled account, an unknown subject, a suspended membership, a missing selection, and a tenant the user is not an active member of do not run that work.

`bomi_app` and `bomi_login` stay `NOLOGIN`. No password is issued. A future holder of a role that can `SET ROLE bomi_app` can still set the actor without a token. No Supabase project is created. No HTTP login route is mounted.

The closure report is `BOMI-IMPL-002-final-closure-report.md`.
