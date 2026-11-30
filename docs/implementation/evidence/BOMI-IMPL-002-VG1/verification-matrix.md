# BOMI-IMPL-002-VG1 verification matrix

Statuses: PASS, FAIL, PARTIAL, NOT TESTED, BLOCKED, NOT APPLICABLE.

| Check | Status | Evidence |
| --- | --- | --- |
| HS256 only, reject `none` and other algorithms | PASS | Jest, `verify-supabase-jwt.spec.ts` |
| Signature, altered payload, secret mismatch | PASS | Jest |
| UUID `sub`, `exp`, `nbf`, claim types | PASS | Jest |
| Issuer and audience from server configuration | PASS | Jest. `aud` string and array |
| Missing secret, issuer, or audience | PASS | `identity_not_configured`, no SQL |
| Disabled and unknown subject | PASS | PostgreSQL lifecycle |
| Suspended membership and later suspension | PASS | PostgreSQL lifecycle |
| Ambiguous tenant and unauthorised tenant | PASS | PostgreSQL lifecycle and Jest |
| Protected work inside the same transaction | PASS | Jest order, lifecycle reads |
| Rollback on statement failure and connection reuse | PASS | Lifecycle |
| Superuser session refused | PASS | Lifecycle |
| Pool reuse and two concurrent connections | PASS | Lifecycle, 2 pooled connections plus 1 admin |
| Cross-tenant read, insert, update, move, delete | PASS | `pnpm test:isolation` |
| Audit and evidence immutability | PASS | `pnpm test:isolation` |
| `PUBLIC` table and function grants | PASS | Isolation |
| `bomi_app` and `bomi_login` are `NOLOGIN` and not superuser | PASS | Isolation |
| SECURITY DEFINER `search_path` and owner | PASS | Isolation |
| Selected tenant required by RLS | PASS | Lifecycle multi-membership case |
| Route audit | PASS | No tenant-data route exists. Health does not read tenant tables |
| Live Supabase authentication | NOT APPLICABLE | No project exists |
| Asymmetric signing keys | NOT APPLICABLE | Not the approved HS256 path. Owner decision if required |
| Local install, validate, typecheck, lint, test, isolation, build | PASS | `local-verification.txt`, each exit 0 |
| Playwright in `mcr.microsoft.com/playwright:v1.65.1-noble`, `CI=true` | PASS | `playwright-ci-image-retry-2.txt`, 2 passed. Earlier attempts failed and are kept |
| Hosted Actions for this remediation | BLOCKED | Not pushed. The earlier run of `08862138` is in `github-actions.txt` and does not include these fixes |
