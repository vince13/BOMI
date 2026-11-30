# Row-level security and authorisation

## Two different questions

Supabase Auth answers "who is this login?". BOMI answers "which tenants may this person act in, and which action is allowed?". A valid login with no active membership is not a tenant.

The pure rule is `resolveAuthorisedTenant` in `packages/permissions`. A client may send a tenant id only as a selection. If that id is not an active membership of the authenticated user, the request is refused. If the user has several active memberships and sends none, the request is refused rather than guessed.

## Database

`bomi_app` is `NOLOGIN`, `NOSUPERUSER`, and `NOBYPASSRLS` in the foundation migration. A deployed environment will give it a password and `LOGIN`, still without bypass. That login does not exist in this package. `openAuthorisedSession` is the request path:

1. Verify the Supabase-shaped JWT. A missing secret or a bad token stops before any SQL.
2. `BEGIN`, then `SET LOCAL ROLE bomi_app`.
3. Resolve the BOMI `user_accounts` row with `bomi.user_account_for_subject`. That row is not an employment record. The function does not check the token.
4. `SELECT set_config('bomi.user_account_id', <id>, true)` so the value dies with the transaction.
5. Read memberships under row-level security and decide the tenant with `resolveAuthorisedTenant`.

`bomi.is_active_member` is `SECURITY DEFINER` and returns only a boolean. Its `search_path` is fixed. It exists so a membership check can see the membership table without opening that table to a full tenant read.

Policies:

- A user reads only their own account and their own memberships.
- Organisations, audit events, and evidence metadata require an active membership of that tenant.
- `bomi_app` cannot `UPDATE` or `DELETE` audit events or evidence metadata.
- `bomi_app` cannot `DELETE` the other foundation tables either.

Superusers bypass row-level security even when it is forced. The migration role and the Supabase service role are in that category for practical purposes. They are not used to serve a request.

## What the tests cover

`pnpm test:isolation` loads the reviewed SQL into a disposable database. Setup uses the migration role. The assertions then `SET ROLE bomi_app` and check `current_user`. They cover a member reading and inserting only in their own tenant, a supplied tenant id, a join, cross-tenant insert, update, move, and delete, audit and evidence immutability, a missing actor, a suspended membership, transaction-local context dying at `COMMIT`, a session-level setting surviving until it is cleared, two connections keeping separate actors, and a verified subject mapping to one account for one transaction.

The Jest tests cover the application rule that a tenant id without a verified user is ignored.

## Trust boundary of the actor setting

`bomi.user_account_id` is a database setting, not a proof of identity.

- Any session that can run SQL as `bomi_app` can set it. Today `bomi_app` is `NOLOGIN`, so that session exists only after a privileged role runs `SET ROLE`.
- `set_config(..., true)` lasts for the current transaction. `set_config(..., false)` lasts for the connection and will leak to the next request on a pool. The supported call is the transaction-local one.
- No HTTP route sets the value. A browser cannot supply it.
- If the `bomi_app` password is later issued and that role can connect, possession of the password is enough to impersonate any user. The application path verifies a token before it writes the setting. A direct SQL session can still set it.
- The setting does not protect against a superuser, a role with `BYPASSRLS`, or the migration role.

## BOMI-IMPL-002

`verifySupabaseAccessToken` checks an HS256 Supabase-shaped token. `openAuthorisedSession` then, in one transaction, calls `bomi.user_account_for_subject`, `SET LOCAL ROLE bomi_app`, and `set_config(..., true)`. The tenant decision is still `resolveAuthorisedTenant`. No Supabase project is created. `bomi_app` stays `NOLOGIN`. A database credential can still choose an actor if it can run SQL. The browser does not receive that credential.
