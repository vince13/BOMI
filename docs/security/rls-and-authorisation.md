# Row-level security and authorisation

## Two different questions

Supabase Auth answers "who is this login?". BOMI answers "which tenants may this person act in, and which action is allowed?". A valid login with no active membership is not a tenant.

The pure rule is `resolveAuthorisedTenant` in `packages/permissions`. A client may send a tenant id only as a selection. If that id is not an active membership of the authenticated user, the request is refused. If the user has several active memberships and sends none, the request is refused rather than guessed.

## Database

`bomi_app` is `NOLOGIN`, `NOSUPERUSER`, and `NOBYPASSRLS` in the foundation migration. A deployed environment will give it a password and `LOGIN`, still without bypass. The NestJS process will, inside one transaction:

1. Verify the Supabase JWT.
2. Resolve the BOMI `user_accounts` row. That row is not an employment record.
3. `SELECT set_config('bomi.user_account_id', <id>, true)` so the value dies with the transaction.
4. Run the statement as `bomi_app`.

`bomi.is_active_member` is `SECURITY DEFINER` and returns only a boolean. Its `search_path` is fixed. It exists so a membership check can see the membership table without opening that table to a full tenant read.

Policies:

- A user reads only their own account and their own memberships.
- Organisations, audit events, and evidence metadata require an active membership of that tenant.
- `bomi_app` cannot `UPDATE` or `DELETE` audit events or evidence metadata.
- `bomi_app` cannot `DELETE` the other foundation tables either.

Superusers bypass row-level security even when it is forced. The migration role and the Supabase service role are in that category for practical purposes. They are not used to serve a request.

## What the tests cover

`scripts/database/tenant-isolation.mjs` loads the reviewed SQL into a disposable database and checks four outcomes: an active member sees one tenant, a cross-tenant insert is rejected, an audit update is rejected, and a suspended member or a missing actor sees nothing.

The Jest tests cover the application rule that a tenant id without a verified user is ignored.

## Not done yet

The NestJS process does not yet open a `bomi_app` transaction against Supabase, because no Supabase project has been created. Until that wiring exists, the HTTP API exposes health only. The authorisation function is covered without pretending a database lookup is configured.
