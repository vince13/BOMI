# BOMI-IMPL-001 final closure report

Report ID: BOMI-IMPL-001-VG2
Date: 29 November 2026. Corrected 30 November 2026.
Package: BOMI-IMPL-001 — Project reconstruction and engineering foundation
Status: implemented and locally verified. **Not accepted.** Hosted CI was not run.

This report is the closure record. It does not accept the package.

## 1. Executive summary

The foundation is in place and the corrected local checks pass. Row-level security was exercised as `bomi_app` from a separate Node container. The database container ran PostgreSQL only. NestJS and Next.js build. The Playwright suite passed inside `mcr.microsoft.com/playwright:v1.65.1-noble` with that image's Chromium.

An earlier closure left two gaps. Isolation had installed Node inside the database container, and that install failed once with a disk error and then a DNS error. The Playwright Linux image pull was stopped before it finished. Those attempts remain in the evidence directory. They are not the final results.

Hosted GitHub Actions did not run. Rechecked on 30 November 2026: no GitHub CLI, no `GH_TOKEN` or `GITHUB_TOKEN`, no git remote, and no Origin namespace. That is not a local-test result. The workflow is pinned and ready for a push that does not rewrite history.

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
| `a75bbe2d75c9a8f14ed3b04736be5d0fa44f5bf6` | Record the BOMI-IMPL-001 closure report |
| `58d0feb6452fb2b0b5ee806d26eb0e33e09602b0` | Record the closure commit hashes |

Nothing was reset, squashed, rebased, or force-pushed. The correction that removes the Node install from PostgreSQL, and the evidence for the Linux Playwright run, follow `58d0feb`. There is no remote, so nothing was pushed. `.gitignore` still excludes environment files, dependencies, and build output. The tip after that correction is in `git-status.txt`.

## 4. Database security and RLS assessment

`bomi_app` is `NOLOGIN`, not a superuser, and does not bypass row-level security. It inherits no roles and owns no tables. The six foundation tables have row-level security enabled and forced. `PUBLIC` has no grants on them. `bomi_app` cannot create a table. Audit events and evidence metadata cannot be updated or deleted by that role. There is no view. `bomi.is_active_member` returns only a boolean, is `SECURITY DEFINER`, and uses a fixed `search_path`.

The migration connection is the local superuser. The harness uses it to build and seed the disposable database, then `SET ROLE bomi_app` and checks `current_user` before the assertions. A superuser still bypasses forced row-level security. Request traffic must not use one.

`bomi.user_account_id` is a setting, not a verified identity. A session that can run SQL as `bomi_app` can choose the actor. Today the role cannot log in, and no HTTP route writes the setting. Transaction-local use dies at `COMMIT`. A session-level setting survives until it is cleared, and the harness shows that. Token verification before the write belongs to BOMI-IMPL-002 and was not implemented.

## 5. Tenant isolation results

Earlier attempts, kept as history:

- `isolation.txt` records a pass that ran Node inside the PostgreSQL container after `apk add nodejs`. That setup is withdrawn.
- The combined sequence in `local-verification.txt` failed while that install extracted Node (I/O error, then DNS).

The corrected runner does not install anything in the database container. If the Mac can open port 54329, the repository's Node runs the harness. On this Mac, Colima still refuses that port. The runner then starts `node:22-alpine` on the same Docker network and connects to `bomi-isolation-pg:5432`. Hosted CI is unchanged: `DATABASE_ADMIN_URL` points at the workflow's Postgres service, and Docker is not started.

`pnpm test:isolation` passed in the corrected sequence. PostgreSQL 16.16. The assertions ran as `bomi_app`. Evidence: `isolation-node-container.txt`.

Covered and passed: own-tenant read and insert, cross-tenant read, insert, update, move, and delete, missing actor, suspended membership, audit and evidence immutability, a supplied tenant id, a join, the membership function, context cleared after commit, two concurrent connections, and no `PUBLIC` grants.

## 6. R2 security assessment

The adapter accepts a key only when it is the authorised tenant UUID plus safe segments. The authorised id is a separate argument. Missing credentials fail closed and the failure value does not contain the secret. Presign expiry defaults to 300 seconds and is rejected above 900. The put has no ACL. Presign failures are replaced with a generic error. The web build does not contain the secret. Jest covers the key, traversal, configuration, and the absence of a delete method.

Download, delete, overwrite, and a check of `evidence_objects` before signing are not implemented. They are not secured. They have to be built, and original evidence has to stay immutable, before those operations exist. No bucket was created and no object was uploaded.

## 7. Frontend and backend results

`local-verification.txt` is the earlier sequence. Its isolation step failed. The commands below are the sequence run after the runner was corrected. One invocation, exit 0. Evidence: `local-verification-corrected.txt`.

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Pass |
| `pnpm db:validate` | Pass |
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass |
| `pnpm test` | Pass, 16 tests |
| `pnpm test:isolation` | Pass, Node container on the database network, role `bomi_app` |
| `pnpm build` | Pass. No Next.js ESLint-plugin warning |

Versions: Node 24.20.0 on the Mac, pnpm 10.15.0, Next.js 15.5.29, NestJS 11.2.12, Prisma 6.19.3, PostgreSQL 16.16, Playwright 1.65.1. The isolation container used `node:22-alpine` (`sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a`).

Health and OpenAPI are covered by Jest. Routes in the production build: `/`, `/_not-found`, `/api/health`, `/manifest.webmanifest`.

## 8. Playwright results

Two earlier pulls of `mcr.microsoft.com/playwright:v1.65.1-noble` were stopped before they finished. That record stays in `playwright-ci-browser.txt`. The Mac Chrome run, 2 passed in 20.9s, stays in `playwright-local.txt`.

The image pull was started again and left running until it finished. Digest `sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`. The suite then ran inside that image with `CI=true` and without `PLAYWRIGHT_CHROME`. The image's Chromium revision is 1255, which is the revision Playwright 1.65.1 installs. Result: **2 passed (1.9m), exit 0.** Evidence: `playwright-ci-image.txt`.

The dependency install inside that container took about 10 hours because it downloaded the lockfile again. The tests themselves took 1.9 minutes. GitHub's Ubuntu job has still not run.

## 9. GitHub Actions result

Not run. Status: blocked. This was checked again on 30 November 2026. Evidence: `github-actions.txt` and `github-actions-recheck.txt`.

Exact blocker: `gh` is not installed, the environment has neither `GH_TOKEN` nor `GITHUB_TOKEN`, `git remote` is empty, and Cursor Origin returned no namespace. No repository was created. The credential store was not read. Local commands are not a hosted run.

The workflow file is ready. Third-party actions are pinned to the commits listed in `github-actions.txt`. Token permission is `contents: read`. A failed mandatory step fails the job. Dependabot watches npm and GitHub Actions. Reading the YAML is not a hosted result.

## 10. Architecture and documentation reconciliation

P00–P21 is the whole planning series. There is no P22. P10 is approved on 29 November 2026 and is not implemented. Vercel, Supabase, and Cloudflare R2 remain the approved providers and are not provisioned. AWS is not a default. The S3 client is aimed at R2. Fly.io is not approved. Resend is not approved. The monitoring destination is undecided. The Supabase region is undecided and cannot be changed after the project is created. Supabase publishes no African region. Backend-to-database latency is the criterion for the later region choice. No paid project was created. No production deployment and no live data migration occurred. No industry module and no AI capability were added. The documents do not describe a finished live login.

## 11. Cost and infrastructure position

Nothing was purchased. The about $45 a month figure is a staging subscription floor: Vercel Pro at $20 plus Supabase Pro at $25. It is not a production operating cost. Usage, a running API, email above the free cap, monitoring, point-in-time recovery, tax, and support are outside it.

Recovery point and recovery time are not defined. Daily Supabase backups, once a Pro project exists, can lose up to a day. Point-in-time recovery was not bought. R2 object retention is not configured. A restore has to bring the database and the evidence bytes back to the same point. That procedure has not been rehearsed, because there is nothing to restore. See `docs/operations/backup-and-recovery.md`.

## 12. Remaining limitations

- Hosted CI has not run. The blocker is the missing GitHub access named in section 9.
- Colima v0.10.3 still does not publish port 54329 to the Mac. Local isolation uses a separate Node container. Hosted CI uses the workflow's Postgres service and does not start Docker.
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

## Owner acceptance

On 30 November 2026 the owner accepted BOMI-IMPL-001 with the documented hosted-CI exception. Section 14 stays as written. Acceptance does not record a GitHub Actions pass. BOMI-IMPL-002 is a separate package and is not accepted by this note.
