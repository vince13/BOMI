# BOMI-IMPL-001 final closure report

Report ID: BOMI-IMPL-001-VG2
Date: 29 November 2026
Package: BOMI-IMPL-001 — Project reconstruction and engineering foundation
Status: implemented and locally verified. **Not accepted.** Hosted CI was not run.

This report is the closure record. It does not accept the package.

## 1. Executive summary

The foundation is in place and the local checks pass. Row-level security was exercised as `bomi_app`. The R2 adapter's upload boundary is tested. NestJS and Next.js build. Playwright passes on this Mac with the installed Chrome.

Hosted GitHub Actions did not run. This session had no GitHub CLI, no GitHub token, no git remote, and no Origin namespace. The workflow is pinned and ready for a push that does not rewrite history. A Playwright Linux image pull did not finish, so the Ubuntu browser was not run here. That browser job is the one in the workflow.

I recommend the owner accept BOMI-IMPL-001 as the unreleased foundation, with hosted CI recorded as blocked rather than passed. If a green GitHub run is a condition of acceptance, that is the remaining external step.

## 2. Final scope delivered

Delivered: the planning record, the monorepo, the Next.js PWA foundation, the NestJS health and OpenAPI foundation, Prisma plus the reviewed SQL, tenant-isolation tests, the R2 upload adapter, CI configuration, and the evaluations for host, queue, email, cost, and recovery.

Not delivered, and not part of this package: a live Supabase token check, a database session from the API, industry modules, AI, a bucket, a paid project, production, or live client data.

## 3. Repository and commit history

Verified ancestry, parent before parent:

| Commit | Subject |
| --- | --- |
| `a2a348ac679c8a9fd006eb9fc9ebcd8ec27a0518` | Establish the BOMI engineering foundation |
| `6e048496d2693087e74ce592b00f60770cb0b3d8` | Record the foundation commit hash in the session report |
| `cfb606e787c5719e392e29828d1e5df0a1aee9b2` | Close the isolation, storage, and lint gaps found in review |
| `6e0bef1c1ffbce22257dd3ab7fde39b9dd58b15a` | Record the BOMI-IMPL-001 verification evidence |
| `9784d2b3b1d72ef99e3689c38d5bb16a745eff26` | Pin the CI actions and state the recovery limits |

Nothing was reset, squashed, rebased, or force-pushed. The commit that adds this report follows `9784d2b`. There is no remote, so nothing was pushed. `.gitignore` still excludes environment files, dependencies, and build output. The exact tip is in `docs/implementation/evidence/BOMI-IMPL-001-final/git-status.txt` after the recording commit.

## 4. Database security and RLS assessment

`bomi_app` is `NOLOGIN`, not a superuser, and does not bypass row-level security. It inherits no roles and owns no tables. The six foundation tables have row-level security enabled and forced. `PUBLIC` has no grants on them. `bomi_app` cannot create a table. Audit events and evidence metadata cannot be updated or deleted by that role. There is no view. `bomi.is_active_member` returns only a boolean, is `SECURITY DEFINER`, and uses a fixed `search_path`.

The migration connection is the local superuser. The harness uses it to build and seed the disposable database, then `SET ROLE bomi_app` and checks `current_user` before the assertions. A superuser still bypasses forced row-level security. Request traffic must not use one.

`bomi.user_account_id` is a setting, not a verified identity. A session that can run SQL as `bomi_app` can choose the actor. Today the role cannot log in, and no HTTP route writes the setting. Transaction-local use dies at `COMMIT`. A session-level setting survives until it is cleared, and the harness shows that. Token verification before the write belongs to BOMI-IMPL-002 and was not implemented.

## 5. Tenant isolation results

`pnpm test:isolation` passed on the rerun recorded in `docs/implementation/evidence/BOMI-IMPL-001-final/isolation.txt`. PostgreSQL 16.16. Role `bomi_app`.

The combined sequence's first isolation attempt failed while Alpine extracted Node (I/O error, then DNS). That was the VM, not a policy failure. The rerun passed without a code change. The runner now retries the Node install.

Covered and passed: own-tenant read and insert, cross-tenant read, insert, update, move, and delete, missing actor, suspended membership, audit and evidence immutability, a supplied tenant id, a join, the membership function, context cleared after commit, two concurrent connections, and no `PUBLIC` grants.

## 6. R2 security assessment

The adapter accepts a key only when it is the authorised tenant UUID plus safe segments. The authorised id is a separate argument. Missing credentials fail closed and the failure value does not contain the secret. Presign expiry defaults to 300 seconds and is rejected above 900. The put has no ACL. Presign failures are replaced with a generic error. The web build does not contain the secret. Jest covers the key, traversal, configuration, and the absence of a delete method.

Download, delete, overwrite, and a check of `evidence_objects` before signing are not implemented. They are not secured. They have to be built, and original evidence has to stay immutable, before those operations exist. No bucket was created and no object was uploaded.

## 7. Frontend and backend results

After the final code edits:

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Pass |
| `pnpm db:validate` | Pass |
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass |
| `pnpm test` | Pass, 16 tests |
| `pnpm test:isolation` | Fail in the combined run, pass on the immediate rerun |
| `pnpm build` | Pass. No Next.js ESLint-plugin warning |

Versions: Node 24.20.0, pnpm 10.15.0, Next.js 15.5.29, NestJS 11.2.12, Prisma 6.19.3, PostgreSQL 16.16, Playwright 1.65.1.

Health and OpenAPI are covered by Jest. Routes in the production build: `/`, `/_not-found`, `/api/health`, `/manifest.webmanifest`.

## 8. Playwright results

`PLAYWRIGHT_CHROME=1 pnpm test:e2e`: 2 passed in 20.9s, using the Chrome installed on this Mac. Playwright 1.65.1 does not support its bundled Chromium on this operating system.

The Ubuntu browser was not run. `docker pull mcr.microsoft.com/playwright:v1.65.1-noble` was still incomplete after more than seven minutes and was stopped so it would not repeat the disk error seen during isolation. The workflow job that installs Chromium on `ubuntu-latest` is the supported run, and it was not started.

## 9. GitHub Actions result

Not run. Status: blocked.

Blocker: no GitHub CLI, no GitHub token in the environment, no git remote, and no Origin namespace. The credential store was not read. A public repository was not created.

The workflow file is ready. Third-party actions are pinned to the commits listed in `github-actions.txt`. Token permission is `contents: read`. A failed mandatory step fails the job. Dependabot watches npm and GitHub Actions. Reading the YAML is not a hosted result.

## 10. Architecture and documentation reconciliation

P00–P21 is the whole planning series. There is no P22. P10 is approved on 29 November 2026 and is not implemented. Vercel, Supabase, and Cloudflare R2 remain the approved providers and are not provisioned. AWS is not a default. The S3 client is aimed at R2. Fly.io is not approved. Resend is not approved. The monitoring destination is undecided. The Supabase region is undecided and cannot be changed after the project is created. Supabase publishes no African region. Backend-to-database latency is the criterion for the later region choice. No paid project was created. No production deployment and no live data migration occurred. No industry module and no AI capability were added. The documents do not describe a finished live login.

## 11. Cost and infrastructure position

Nothing was purchased. The about $45 a month figure is a staging subscription floor: Vercel Pro at $20 plus Supabase Pro at $25. It is not a production operating cost. Usage, a running API, email above the free cap, monitoring, point-in-time recovery, tax, and support are outside it.

Recovery point and recovery time are not defined. Daily Supabase backups, once a Pro project exists, can lose up to a day. Point-in-time recovery was not bought. R2 object retention is not configured. A restore has to bring the database and the evidence bytes back to the same point. That procedure has not been rehearsed, because there is nothing to restore. See `docs/operations/backup-and-recovery.md`.

## 12. Remaining limitations

- Hosted CI has not run.
- The Ubuntu Playwright browser has not run in this session.
- On this Mac, Colima does not publish the database port, so local isolation runs Node inside the database container. Hosted CI uses the service port and does not do that.
- The actor setting is not authentication.
- The API does not open a database session.
- R2 read, delete, and metadata authorisation are not built.
- Host, region, email, and monitoring are undecided.
- Recovery targets are undefined.

## 13. Outstanding external decisions

1. Accept or return BOMI-IMPL-001. A green GitHub Actions run, if required before acceptance, needs a private GitHub login. This session could not create one.
2. Choose the NestJS host and the Supabase region together. Fly.io is not approved.
3. Approve or reject Resend.
4. Choose a monitoring destination when a staging project exists.
5. Authorise paid staging projects separately.
6. Define recovery point and recovery time, and decide on point-in-time recovery and R2 object retention, before client data exists.
7. Authorise BOMI-IMPL-002 separately for the token-to-session path.

## 14. Acceptance-readiness recommendation

The local foundation is complete enough for an owner decision. History is intact. The local build and tests pass. Isolation passes as `bomi_app`. The R2 controls that exist are tested. The Next.js ESLint warning stays resolved. Documentation matches the implementation. No unauthorised provider or module was added. The actor-setting limit and the missing R2 operations are disclosed. Hosted CI is blocked, not passed.

Recommendation: **ready for owner acceptance as the unreleased foundation.** I do not mark it accepted. I do not recommend starting BOMI-IMPL-002 until the owner accepts or returns this package.

## Evidence

`docs/implementation/evidence/BOMI-IMPL-001-final/`
