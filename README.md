# BOMI

Business Operations and Management Infrastructure, operated by TechMaloo Analytica Ltd.

You own the business. BOMI provides the management infrastructure to operate it.

BOMI-IMPL-001, BOMI-IMPL-002, BOMI-IMPL-003, BOMI-IMPL-006, BOMI-IMPL-004, BOMI-IMPL-005, BOMI-IMPL-007, BOMI-IMPL-008, BOMI-IMPL-009, BOMI-IMPL-010, BOMI-IMPL-011, BOMI-IMPL-012, and BOMI-IMPL-013 (Construction Release 1, P10 C1–C3 only) are accepted at the database, RLS, and application-kernel layer (`apps/server` mounts `/health` only; zero domain HTTP routes or PWA operational screens exist yet). `P10 C4–C12` and other deferred capabilities, retained residuals, owner gates, and deployment gates are recorded in `docs/implementation/deferred-scope-register.md`. Platform Operationalisation governance and the proposed next scope gate (`docs/implementation/BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md`, `docs/implementation/BOMI-IMPL-014-SCOPE.md`) await owner decisions. The package list and execution order are in `docs/implementation/implementation-register.md`. Production is not provisioned.

## Source of the plan

The approved planning series is P00–P21. The exported conversations are in `docs/project-history/source/`. The owner directive of 29 November 2026 approves P02, P05, and P10, and selects Vercel, Supabase, and Cloudflare R2. AWS is not a default dependency.

## Applications

| Path          | Responsibility                                                           |
| ------------- | ------------------------------------------------------------------------ |
| `apps/web`    | Next.js progressive web app, hosted on Vercel when a project is approved |
| `apps/server` | NestJS API. The hosting provider is recommended and not yet approved     |

Shared rules for tenant selection live in `packages/permissions`. The database role, reviewed SQL, and row-level security live under `database/`.

## Local checks

```bash
pnpm install
pnpm db:validate
pnpm typecheck
pnpm lint
pnpm test
pnpm test:isolation
pnpm --filter @bomi/web build
```

`pnpm test:isolation` creates and drops a disposable database named `bomi_isolation`. The script starts PostgreSQL itself when `DATABASE_ADMIN_URL` is not already set.

## What this package does not do

It does not deploy production, import client records, connect payments or cameras, or turn on AI. Backend hosting, transactional email, and the monitoring destination still need an owner decision. Those recommendations are in `docs/operations/`.
