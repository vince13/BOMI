# Row-level security and authorisation

## Two different questions

Supabase Auth answers "who is this login?". BOMI answers "which tenants may this person act in, and which action is allowed?". A valid login with no active membership is not a tenant.

The pure rule is `resolveAuthorisedTenant` in `packages/permissions`. A client may send a tenant id only as a selection. If that id is not an active membership of the authenticated user, the request is refused. If the user has several active memberships and sends none, the request is refused rather than guessed.

## Database

`bomi_app` is `NOLOGIN`, `NOSUPERUSER`, and `NOBYPASSRLS`. `bomi_login` is the intended request connection role. It is also `NOLOGIN` until an operations decision issues a password, and it does not inherit `bomi_app` table grants. `openAuthorisedSession` is the request path:

1. Verify the HS256 token, including issuer and audience from server configuration. A missing secret, issuer, or audience returns `identity_not_configured` and runs no SQL. A bad token returns `unauthenticated` and runs no SQL.
2. Refuse the connection when `session_user` is a superuser or has `BYPASSRLS` (`request_role_not_permitted`).
3. `BEGIN`, then `SET LOCAL ROLE bomi_app`.
4. Resolve the active BOMI `user_accounts` row with `bomi.user_account_for_subject`. A disabled or unknown subject returns `unauthenticated`. The function does not check the token.
5. `set_config('bomi.user_account_id', <id>, true)`.
6. Read that account's memberships under row-level security and decide the tenant with `resolveAuthorisedTenant`. A denied decision rolls back and does not run protected work.
7. `set_config('bomi.tenant_id', <tenant>, true)`, then run protected statements on the same connection. Policies require both an active membership and this selected tenant.
8. `COMMIT`, then clear both settings and `RESET ROLE` before the connection returns to the pool.

`bomi.is_active_member` is `SECURITY DEFINER` and returns only a boolean. Its `search_path` is fixed. It exists so a membership check can see the membership table without opening that table to a full tenant read.

Policies:

- A user reads only their own account and their own memberships.
- Organisations, audit events, and evidence metadata require an active membership of that tenant.
- `bomi_app` cannot `UPDATE` or `DELETE` audit events or evidence metadata.
- `bomi_app` cannot `DELETE` the other foundation tables either.

Superusers bypass row-level security even when it is forced. The migration role and the Supabase service role are in that category for practical purposes. They are not used to serve a request.

## What the tests cover

`pnpm test:isolation` loads the reviewed SQL into a disposable database. Setup uses the migration role. The assertions then `SET ROLE bomi_app` and check `current_user`. They cover a member reading and inserting only in their own tenant, a supplied tenant id, a join, cross-tenant insert, update, move, and delete, audit and evidence immutability, a missing actor, an unknown actor, a suspended membership, transaction-local context dying at `COMMIT`, a session-level setting surviving until it is cleared, two connections keeping separate actors, and a verified subject mapping to one account for one transaction. The same command then runs `scripts/database/session-lifecycle.mjs`, which calls `openAuthorisedSession` on PostgreSQL through two reused connections.

The Jest tests cover token claim checks and the session rules that do not need a database. They are not a substitute for the PostgreSQL run.

## Trust boundary of the actor setting

`bomi.user_account_id` is a database setting, not a proof of identity.

- Any session that can run SQL as `bomi_app` can set the actor and the selected tenant. `bomi_app` is `NOLOGIN`. `bomi_login` can `SET ROLE bomi_app` once it is allowed to connect. Possession of that future password is enough to impersonate a user without a token. `NOLOGIN` on `bomi_app` does not close that gap.
- The application path verifies a token before it writes either setting. A direct SQL session can still set them.
- `set_config(..., true)` lasts for the current transaction. `set_config(..., false)` lasts for the connection. `openAuthorisedSession` clears both settings before it returns the connection.
- No HTTP route sets the values. A browser cannot supply them.
- The settings do not protect against a superuser, a role with `BYPASSRLS`, or the migration role. `openAuthorisedSession` refuses those session users.

## BOMI-IMPL-002

`verifySupabaseAccessToken` checks HS256, a UUID `sub`, `exp`, optional `nbf`, and the server-configured issuer and audience. It does not accept asymmetric Supabase signing keys. `openAuthorisedSession` maps the subject, selects one tenant, and runs caller work in that transaction. No Supabase project is created. `bomi_app` and `bomi_login` stay `NOLOGIN`. A future database credential that can assume `bomi_app` can still choose an actor. The browser does not receive that credential.

`authoriseTenantRequest` does not open this session. It is not a path to tenant data.
