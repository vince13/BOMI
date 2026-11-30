# BOMI-IMPL-002

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026.

| Record | Value |
| --- | --- |
| Package | BOMI-IMPL-002 — Identity, Authentication and Database Session Security |
| Accepted HEAD | `df4b8d789a9cda78ade696f519bfae61ed529688` |
| Remediation commit | `7a27ee813d34d53332cd8239a4f0bbed4700b163` |
| Closure report | `docs/implementation/BOMI-IMPL-002-final-closure-report.md` |
| Evidence | `docs/implementation/evidence/BOMI-IMPL-002-VG1/` |

The owner accepted the package. Section 16 of the closure report is the recommendation written before that acceptance. Acceptance does not close the exceptions below, and it does not authorise BOMI-IMPL-003.

Accepted exceptions and follow-up requirements:

1. Hosted GitHub Actions has not run the remediation commits. The successful hosted run of `08862138d8463fa8b550929f70b68c76cad4e4c6` does not verify `7a27ee8` or `df4b8d7`.
2. No live Supabase project or live integration exists.
3. The verifier supports HS256 only. Asymmetric signing, JWKS, and key rotation remain unresolved until a project signing configuration is chosen.
4. A database credential that can assume `bomi_app` can still set the actor without presenting a verified token. `bomi_app` and `bomi_login` stay `NOLOGIN`.
5. The personal access token was removed from the local Git remote URL. Revoke that token if it is still valid.

Acceptance of BOMI-IMPL-003 on the same date does not close exception 4.

Objective: verify a Supabase-shaped access token and open one database transaction as `bomi_app`.

The verifier accepts HS256 signed with the server JWT secret. It requires a UUID `sub`, a future `exp`, a configured issuer, and a configured audience. `aud` may be that string or an array containing it. `nbf`, when present, must not be in the future. Missing secret, issuer, or audience returns `identity_not_configured`.

`openAuthorisedSession` refuses a superuser or `BYPASSRLS` session user. It maps the subject with `bomi.user_account_for_subject`, sets the actor and the selected tenant with transaction-local `set_config`, and runs protected work on that same connection before `COMMIT`. The connection is cleared before it returns to a pool. A disabled account, an unknown subject, a suspended membership, a missing selection, and a tenant the user is not an active member of do not run that work.

No HTTP login route is mounted.
