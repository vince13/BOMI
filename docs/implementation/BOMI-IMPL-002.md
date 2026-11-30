# BOMI-IMPL-002

Status: **implemented, not accepted**.

Objective: verify a Supabase-shaped access token and open one database transaction as `bomi_app`.

This package does not create a Supabase project, issue a `bomi_app` login, or turn the actor setting into a complete identity system. A holder of the database credential can still set the actor. The application path no longer does that from an unverified client value.

What it does:

- `verifySupabaseAccessToken` accepts only HS256, a current expiry, and a UUID subject.
- `openAuthorisedSession` maps that subject with `bomi.user_account_for_subject`, then `SET LOCAL ROLE bomi_app` and `set_config(..., true)`.
- The tenant decision still comes from `resolveAuthorisedTenant`.
- Missing signing configuration fails closed. No live project is required for the tests.

The isolation harness applies `database/functions/002_subject_identity.sql` and checks the mapping on PostgreSQL.

Local verification on 30 November 2026: typecheck, lint, and Jest (22 tests) passed. `pnpm test:isolation` passed as `bomi_app`, including the verified-subject transaction. Hosted GitHub Actions was not run. This package is not accepted.
