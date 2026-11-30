# BOMI-IMPL-002 final closure report

Date: 30 November 2026. Package status: **ACCEPTED BY PROJECT OWNER** on 30 November 2026. Section 16 is the recommendation written before that acceptance.

## 1. Original commit and final HEAD

Starting point verified: branch `main`, HEAD `08862138d8463fa8b550929f70b68c76cad4e4c6`, clean working tree, ancestor of the foundation commit.

Remediation and evidence: `7a27ee813d34d53332cd8239a4f0bbed4700b163`. The commit that records this line is the tip. Nothing in this session was pushed.

## 2. Branch and working tree

Branch: `main`. The remote is `https://github.com/vince13/BOMI.git`. A personal access token had been embedded in the local remote URL during an earlier push attempt. It was removed from the local URL and must be revoked if it is still valid. This session did not push.

## 3. Defects found

See `docs/implementation/evidence/BOMI-IMPL-002-VG1/defect-register.md`.

The implementation at `08862138` checked HS256, a UUID subject, and expiry. It did not check issuer or audience. It committed the transaction before protected work could run. It did not clear a reused connection. It accepted a superuser session user. Row-level security allowed every active membership, so a person in two tenants could read the tenant they had not selected. The security-definer functions included `public` on `search_path`.

## 4. Corrections made

- Issuer and audience come from the caller’s server settings. A blank secret, issuer, or audience returns `identity_not_configured` and runs no SQL.
- `openAuthorisedSession` runs the caller’s work on the same connection before `COMMIT`. Denial and statement failure roll back.
- The connection’s actor, selected tenant, and role are cleared before return.
- A superuser or `BYPASSRLS` session user is refused with `request_role_not_permitted`.
- `bomi.tenant_id` is set only after the membership decision. Tenant-owned policies require that value as well as an active membership.
- `bomi_login` exists as `NOLOGIN`, with no password and no inherited table grants. It may `SET ROLE bomi_app`.
- Security-definer `search_path` is `pg_catalog`. `PUBLIC` and `bomi_login` cannot execute the functions.

## 5. JWT claim validation

Assumption: Supabase’s legacy shared secret and HS256. This does not accept RS256, ES256, or JWKS.

Accepted: `alg` HS256, a signature over the header and payload, a UUID `sub`, `iss` equal to the configured issuer, `aud` equal to the configured audience or an array of strings containing it, a finite `exp` in the future, and `nbf` only when it is a finite number not in the future.

Rejected: `none`, any other algorithm, a bad or altered signature, a missing or wrong issuer, a missing or wrong audience, a non-string audience entry, an empty audience array, a missing or non-numeric `exp`, an expired token, a future `nbf`, a non-UUID `sub`, malformed segments, and a blank secret. The verifier does not log the token or the secret. Failures return null. The session turns a bad token into `unauthenticated`.

One configured secret is used. A token signed with a previous secret fails. Rotation means deploying the new secret; old tokens stop verifying. A second simultaneous secret was not added.

## 6. Database role and SECURITY DEFINER review

| Function | Definer | `search_path` | Returns | Execute |
| --- | --- | --- | --- | --- |
| `bomi.current_user_account_id` | no | `pg_catalog` | uuid or null | `bomi_app` |
| `bomi.current_tenant_id` | no | `pg_catalog` | uuid or null | `bomi_app` |
| `bomi.is_active_member` | yes | `pg_catalog` | boolean | `bomi_app` |
| `bomi.user_account_for_subject` | yes | `pg_catalog` | active account id or null | `bomi_app` |

The definer functions are owned by the migration role, not by `bomi_app` or `bomi_login`. References are schema-qualified. `user_account_for_subject` is security definer because `user_accounts` is self-select only, and the actor is not known until the id is returned. It returns no other column. A disabled account returns null. It does not verify a token. Someone who can already act as `bomi_app` can call it, and can also set the actor directly, so the function does not add a path around the application.

`is_active_member` returns a boolean for the current actor and one tenant. It does not list another tenant’s members.

## 7. Actor-context trust boundary

1. There is no deployed request pool. Tests connect as the local superuser, then `SET SESSION AUTHORIZATION bomi_login` before calling the session function. The function refuses the superuser.
2. `openAuthorisedSession` runs `SET LOCAL ROLE bomi_app` inside the transaction.
3. `bomi_login` can assume `bomi_app` and could set `bomi.user_account_id` and `bomi.tenant_id` itself. It has no table grants until it does that.
4. A SQL session as `bomi_app` can read and write within RLS without calling `openAuthorisedSession`.
5. No API route, worker, or scheduled task calls the function. `authoriseTenantRequest` does not open a database session. Prisma is not used on a request path. Health reads no tenant table.
6. Impersonation without a token requires the ability to run SQL as `bomi_app`. Today that requires a superuser or `SET ROLE` from a member role. `NOLOGIN` stops a direct login as `bomi_app`. It does not stop a future password on `bomi_login`. The browser does not receive a database URL.

## 8. Transaction and connection pool

The lifecycle uses two request connections and one admin connection on database `bomi_isolation`. The admin connection seeds rows. The two request connections switch to `bomi_login` and are reused. Assertions after every call: role is `bomi_login`, both settings are empty, `bomi_app` with an empty actor sees no organisations, and `bomi_login` without `SET ROLE` receives `42501`.

Covered: user A then the same connection for user B, a planted session-level actor, an invalid token, a disabled account, a suspended membership, two memberships with no selection, an explicit other tenant, a tenant the user is not in, suspension after a successful session, a statement that fails midway, and both connections at once. User A’s work also fails a cross-tenant insert.

## 9. RLS isolation

`pnpm test:isolation` passed as `bomi_app` after setup by the migration role. Own-tenant read and insert passed. Cross-tenant read, insert, update, move, and delete were blocked. Audit and evidence updates and deletes were blocked. Missing, unknown, and suspended actors saw nothing. `PUBLIC` has no table grants and no execute on the `bomi` functions. Both application roles are `NOLOGIN` and are not superuser. The Node harness runs in a separate container when the host port is refused. Node is not installed in the PostgreSQL container.

## 10. Route and service audit

| Path | Class |
| --- | --- |
| `openAuthorisedSession` | Protected session. No HTTP caller yet. |
| `verifySupabaseAccessToken` | Token check only. |
| `authoriseTenantRequest` | Library helper. No database access. |
| `GET /health`, `GET /api/health` | Process health. No tenant data. |
| SQL under `database/` and `scripts/database/` | Migration and test only. |
| Prisma schema | Shape mirror. No request client. |
| R2 presign | Unchanged. Not an identity path. |
| Workers and schedules | Not implemented. |

No user-facing business endpoint reads tenant data.

## 11. Local command results

From a clean `pnpm install --frozen-lockfile` on 30 November 2026. Log: `docs/implementation/evidence/BOMI-IMPL-002-VG1/local-verification.txt`.

| Command | Exit |
| --- | --- |
| `pnpm install --frozen-lockfile` | 0 |
| `pnpm db:validate` | 0 |
| `pnpm typecheck` | 0 |
| `pnpm lint` | 0 |
| `pnpm test` | 0, 7 suites, 34 tests |
| `pnpm test:isolation` | 0, including `session lifecycle: passed` |
| `pnpm build` | 0 |

Connection mode for isolation was the separate Node container. PostgreSQL 16.16.

## 12. Playwright

Image `mcr.microsoft.com/playwright:v1.65.1-noble`, `CI=true`, browser revision already in that image.

| Attempt | Result |
| --- | --- |
| `playwright-ci-image.txt` | FAIL. The container did not see `/tmp` on this machine. `playwright_exit:1` |
| `playwright-ci-image-retry.txt` | FAIL. `pnpm` copyfile error with the store on the bind mount. `playwright_exit:1` |
| `playwright-ci-image-retry-2.txt` | PASS. Store inside the container. `2 passed (1.9m)`. `playwright_exit:0` |

## 13. GitHub Actions

The workflow on `main` is pinned, uses `contents: read`, a PostgreSQL 16 service, and `DATABASE_ADMIN_URL` for isolation. It does not print secrets. A failed step fails the job. No production credential is required.

Hosted result for `08862138`, before this remediation: foundation run `https://github.com/vince13/BOMI/actions/runs/46394924764` completed with `verify` and `browser` success. That run is not a result for this remediation. This session did not push. Hosted CI for these fixes is **NOT RUN**.

## 14. Outstanding limitations

- A future database credential that can assume `bomi_app` can impersonate a user without a token.
- `bomi_login` cannot connect until `LOGIN` and a password are issued outside this package.
- No live Supabase project, so issuer and secret values are configuration, not a project that was contacted.
- HS256 only.
- No HTTP login route.
- This commit has not been executed by GitHub Actions.

## 15. Not implemented

Live Supabase login, JWKS, a request pool with a password, an HTTP session route, workforce or industry modules, AI, paid infrastructure, production deployment, and a push.

## 16. Recommendation

**Ready for owner acceptance** as the identity and session boundary, with the residual in section 14 stated in the acceptance. I do not mark the package accepted.

Local verification passed. The PostgreSQL tests exercise the session function, not only mocks. Hosted Actions for this remediation has not run. Acceptance does not turn that into a pass.

## Owner acceptance

On 30 November 2026 the project owner accepted BOMI-IMPL-002. Section 16 stays as written.

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Accepted HEAD | `df4b8d789a9cda78ade696f519bfae61ed529688` |
| Remediation commit | `7a27ee813d34d53332cd8239a4f0bbed4700b163` |
| Closure report | `docs/implementation/BOMI-IMPL-002-final-closure-report.md` |
| Evidence | `docs/implementation/evidence/BOMI-IMPL-002-VG1/` |

Exceptions retained with the acceptance:

1. Hosted GitHub Actions has not run the remediation commits. The hosted success on `08862138` does not cover them.
2. No live Supabase project or live integration exists.
3. HS256 only. Asymmetric signing, JWKS, and key rotation are unresolved.
4. A credential that can assume `bomi_app` can set actor context without a verified user token.
5. The personal access token was removed from the local remote URL and still needs revocation if it remains valid.

Acceptance does not authorise BOMI-IMPL-003. A later acceptance of BOMI-IMPL-003 does not close exception 4.
