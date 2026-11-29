# BOMI-IMPL-001 verification report

Report ID: BOMI-IMPL-001-VG1
Date: 29 November 2026
Package: BOMI-IMPL-001 — Project reconstruction and engineering foundation
Assignment: Verification gap closure
Status of the package: implemented, verified to the extent recorded here, **not accepted**

This report does not accept the package. Acceptance remains an owner decision.

## 1. Executive summary

The foundation commits are intact. The local build, lint, Jest, Prisma, and Playwright checks pass. `pnpm test:isolation` now runs the reviewed SQL and performs the tenant checks as `bomi_app`. That command had not succeeded in the original session.

GitHub Actions has not run. There is no remote, and this assignment did not authorise creating one. The R2 adapter's existing upload checks are tested. Download, delete, and a database check before signing are not implemented. The actor setting is not an authentication system.

I recommend the owner review the package for acceptance on the local evidence. I do not describe CI as passed. I do not recommend starting BOMI-IMPL-002 until the owner accepts or returns this package.

## 2. Scope and restrictions followed

Inspected the repository, schema, roles, grants, policies, functions, tenant rule, and R2 adapter. Corrected test, lint, and configuration defects inside the approved architecture. Updated documents that disagreed with the implementation or with Supabase's published regions.

Not started: BOMI-IMPL-002, live Supabase JWT verification, industry modules, AI, cloud projects, purchases, production migrations, live payments, email delivery, or a change of provider. No RLS, audit, or evidence control was weakened. No history was rewritten. Nothing was pushed.

## 3. Repository and Git verification

| Check | Result |
| --- | --- |
| Foundation commit `a2a348ac679c8a9fd006eb9fc9ebcd8ec27a0518` | Present |
| Session-report commit `6e048496d2693087e74ce592b00f60770cb0b3d8` | Present, and it descends from the foundation commit |
| Remote | None |
| Working tree at the start of this assignment | Clean |
| Secrets or dumps in git | None found. `.env.example` has empty placeholders. The tracked secret names are in tests and the secrets note. |

`.gitignore` excludes `.env` and `.env.*` except the example, `node_modules/`, `.toolchain/`, `.pnpm-store/`, `dist/`, `.next/`, coverage, Vercel and Supabase local directories, Playwright output, and generated Prisma client output.

The original session report matches the repository as it was at `6e04849`, including the statement that the Node isolation command had not run. That statement is still true of that session. It is not true after this verification. The report's later addendum says so without rewriting the earlier sections.

Git author configuration was not modified. New commits use the same one-shot author as the foundation commits.

Evidence: `docs/implementation/evidence/BOMI-IMPL-001-VG1/git-and-ci.txt`.

## 4. PostgreSQL role and RLS review

Reviewed SQL:

- `database/migrations/0001_tenant_foundation.sql`
- `database/functions/001_tenant_access.sql`
- `database/policies/001_rls_tenant_isolation.sql`
- `database/prisma/schema.prisma`

Fresh database: `pnpm test:isolation` drops and recreates `bomi_isolation`, applies those three SQL files, then drops the database.

`bomi_app`, as created and then altered by the migration, and as read from `pg_roles` during the test:

| Attribute | Value |
| --- | --- |
| Superuser | false |
| Bypass RLS | false |
| Login | false |
| Create database | false |
| Create role | false |
| Inherit | false |
| Role memberships | none |
| Table ownership | none. All six tables are owned by `postgres` |

The migration connection is the Postgres superuser. The harness uses it to create the database, apply SQL, and seed rows. It then runs `SET ROLE bomi_app` and checks `current_user`. The assertions run as `bomi_app`. A superuser still bypasses RLS. The tests do not treat the superuser session as the proof.

`FORCE ROW LEVEL SECURITY` is enabled on `tenants`, `user_accounts`, `tenant_memberships`, `organisations`, `audit_events`, and `evidence_objects`. Decision for each of those tables: forced RLS stays on, so a non-superuser owner is also subject to the policies. The current owner is the local superuser, which still bypasses. That is acceptable for the disposable test database and is not acceptable for a request connection.

Grants to `bomi_app`:

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| tenants | policy: active member | no grant | no grant | no grant |
| user_accounts | policy: own row | no grant | no grant | no grant |
| tenant_memberships | policy: own rows | no grant | no grant | no grant |
| organisations | policy: active member | policy: active member | policy: active member, including the new tenant | no grant |
| audit_events | policy: active member | policy: active member | no grant | no grant |
| evidence_objects | policy: active member | policy: active member | no grant | no grant |

`PUBLIC` has no grants on these tables. `bomi_app` cannot `CREATE TABLE`. There is no view. `bomi.is_active_member(uuid)` is `SECURITY DEFINER`, returns only a boolean, and uses a fixed `search_path`. It does not hand back another tenant's rows. The harness calls it for Tenant B as Tenant A's actor and gets false.

Prisma validates. Its six models match the six tables. Prisma does not apply the policies. The SQL files remain the security source. Nothing in the migration drops a policy. The only policy edit in this verification adds `REVOKE ALL` from `PUBLIC`.

## 5. Actor identity and trust boundary

`bomi.user_account_id` is a database setting read by `bomi.current_user_account_id()`.

- Who may set it: any session that can execute SQL as `bomi_app`, and the superuser. The role cannot log in today, so an outside client cannot open that session.
- Transaction-local when the third argument of `set_config` is true. The harness reads a row inside the transaction and reads nothing after `COMMIT` on the same connection.
- Session-persistent when the third argument is false. The harness shows that form still sees rows until the setting is cleared. That form is not the supported pattern.
- An untrusted browser cannot set it. No HTTP route writes it.
- If a later package gives `bomi_app` a password and `LOGIN`, that password is enough to impersonate any account. This package does not verify a token. That is BOMI-IMPL-002, and it was not implemented.
- Pool leakage is avoided only by the transaction-local setting. Two connections in the harness keep separate actors.
- Protected: tenant reads and writes once a correct actor is set, and the absence of an actor. Not protected: a stolen `bomi_app` credential, a superuser, or `BYPASSRLS`.

The local tenant function is not an authentication system.

## 6. RLS automated test results

Command: `pnpm test:isolation`
Result: passed, exit 0, PostgreSQL 16.16, role `bomi_app`.

| Case | Result |
| --- | --- |
| Active member reads authorised rows | PASS |
| Tenant A cannot read Tenant B | PASS |
| Tenant A cannot insert into Tenant B | PASS, SQLSTATE 42501 |
| Tenant A cannot update Tenant B | PASS, 0 rows |
| Tenant A cannot move a row into Tenant B | PASS, SQLSTATE 42501 |
| Tenant A cannot delete Tenant B | PASS, SQLSTATE 42501 |
| Missing actor | PASS, 0 rows |
| Suspended membership | PASS, 0 rows |
| Audit update and delete | PASS, SQLSTATE 42501 |
| Evidence update and delete | PASS, SQLSTATE 42501 |
| Supplied tenant id | PASS, 0 rows |
| Context cleared after COMMIT | PASS |
| Concurrent connections | PASS |
| Join and membership function | PASS, no other tenant |

Full output: `docs/implementation/evidence/BOMI-IMPL-001-VG1/isolation.txt`.

## 7. R2 security review and test results

Reviewed `r2-object-storage.ts` and `create-r2-storage.ts`.

The bucket is private in the sense that the put request sets no ACL and the design assumes a private bucket. No bucket was created and no object was uploaded. Missing or blank credentials return `{ ok: false, reason: "not_configured" }` and the secret is not copied into that failure. The web build does not contain the secret names. Presign expiry defaults to 300 seconds and is rejected above 900. The client points at `https://<account>.r2.cloudflarestorage.com`. Presign errors are replaced with `R2 presign failed` so a thrown client error is not returned raw.

The key must be the authorised tenant UUID plus safe segments. The authorised id is a separate argument from a client-chosen path. A prefix is not authorisation: if a caller passes the same forged id as both the decision and the key, this adapter cannot tell. The server must pass the id that `resolveAuthorisedTenant` already accepted.

Not implemented, and therefore not claimed as secured: download, delete, overwrite of an original, and a lookup of `evidence_objects` before signing.

Jest covers a valid key, a cross-tenant key, traversal and malformed keys, a missing bucket, size and expiry limits, incomplete credentials, and the absence of a delete method. `pnpm test`: 16 passed.

## 8. Frontend and backend verification

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | PASS, after the lockfile was updated for the ESLint packages |
| `pnpm db:validate` | PASS on the re-run |
| `pnpm typecheck` | PASS |
| `pnpm lint` | PASS |
| `pnpm test` | PASS, 5 suites, 16 tests |
| `pnpm test:isolation` | PASS |
| `pnpm build` | PASS. NestJS compiled. Next.js 15.5.29 production build compiled. The Next ESLint warning is gone. |

Versions: Node 24.20.0, pnpm 10.15.0, Next.js 15.5.29, NestJS 11.2.12, Prisma 6.19.3, PostgreSQL 16.16, Playwright 1.65.1.

Health route and OpenAPI document are covered by Jest. The manifest route is in the production build. No test file uses a skip. The web bundle search found no service-role or R2 secret string.

## 9. Playwright verification

`PLAYWRIGHT_CHROME=1 pnpm test:e2e`: 2 passed in 39.5s.

The tests open the foundation page and the web health route. They use the Chrome already installed on this Mac. Playwright 1.65.1 does not support its bundled Chromium on this macOS. The CI job that installs Chromium on Ubuntu has not run. The local result is a real Playwright run. It is not the Ubuntu browser job.

## 10. GitHub Actions and CI

Not executed. Status: **not tested**, not passed.

The workflow, if a remote is later authorised, uses Node 24, the lockfile, Prisma validation, typecheck, lint, Jest, a Postgres 16 service, `pnpm test:isolation` with `DATABASE_ADMIN_URL`, both builds, and a Playwright Chromium install. A failed test fails the job. Permissions are `contents: read`. The third-party actions are pinned to major tags, not SHAs. No secret is stored in the file. Working directories match the repository root.

## 11. Architecture and documentation reconciliation

| Statement | Finding |
| --- | --- |
| P00–P21 is the whole planning series | Still true. No P22. |
| P10 approved 29 November 2026 | Still recorded that way. Construction is not implemented. |
| AWS is not a default | Still true. The S3 client is aimed at R2. Supabase's own regions are cloud regions operated by Supabase. That does not add AWS services to BOMI. |
| Vercel, Supabase, Cloudflare R2 | Approved and unprovisioned. |
| Fly.io | Candidate only. Region no longer stated as decided. Johannesburg remains possible and is a weak pairing because Supabase has no African region. |
| Resend | Recommendation only. |
| Monitoring vendor | Pending. |
| Supabase region | Pending until project creation. Official list has no African region. |
| Paid projects, production, live migration | Unauthorised and not done. |
| Live authentication or tenant session | Not claimed. The system-context diagram is marked as the target, not the current process. |

## 12. Hosting and operational findings

No infrastructure was provisioned.

Supabase's published regions, checked 29 November 2026, are `us-west-1`, `us-west-2`, `us-east-1`, `us-east-2`, `ca-central-1`, `eu-west-1`, `eu-west-2`, `eu-west-3`, `eu-central-1`, `eu-central-2`, `eu-north-1`, `ap-south-1`, `ap-southeast-1`, `ap-southeast-2`, `ap-northeast-1`, `ap-northeast-2`, and `sa-east-1`. The region cannot be changed after the project is created. Source: Supabase's region guide. This project did not measure latency.

A third-party note dated 15 April 2026 quotes about 170 ms from Johannesburg to Ireland and about 175 ms to Frankfurt. Those are not measurements from this repository.

An API in Johannesburg and a database in Europe adds that hop to every query. An API in Frankfurt or London next to `eu-central-1` or `eu-west-1` keeps the database hop short. Users in Nigeria still cross to Europe once per request. Fly's published Africa egress is $0.12 per GB. Evidence should not pass through the API.

The worker needs a persistent process. A Vercel function remains a poor place for NestJS. Fly.io still fits that shape. Render remains the simpler alternative. Neither is approved.

The staging figure of about $45 a month is Vercel Pro at $20 plus Supabase Pro at $25. It is a staging subscription floor. It is not a production operating cost. Variable charges, a running API, email above the free cap, monitoring, point-in-time recovery, tax, and support are outside it.

## 13. Defects discovered

See `docs/implementation/BOMI-IMPL-001-VG1-defect-register.md`.

## 14. Corrections made

- Isolation runner and the expanded `bomi_app` cases.
- `REVOKE ALL` from `PUBLIC` on the six foundation tables.
- Stricter R2 keys and an authorised-tenant argument.
- Presign errors no longer returned raw.
- Next.js ESLint plugin installed and detected.
- `pnpm db:validate` supplies the same local placeholder URL as typecheck.
- Workflow permission `contents: read`.
- Hosting, ADR, technology, decision, security, and system-context wording brought into line with the code and with Supabase's region list.

## 15. Outstanding issues

- GitHub Actions has not run.
- Playwright's bundled Chromium was not installed on this Mac.
- `bomi_app` impersonation is latent until the role can log in.
- R2 read, delete, and metadata authorisation are not built.
- The NestJS process does not open a database session.
- Host, region, email provider, and monitoring destination are undecided.
- No paid project exists.

## 16. Owner decisions required

1. Accept or return BOMI-IMPL-001.
2. Authorise a private GitHub remote if CI is required before acceptance. This verification did not create one.
3. Choose the NestJS host and the Supabase region together. Fly.io is not approved.
4. Approve or reject Resend.
5. Choose a monitoring destination when a staging project exists.
6. Authorise the first paid staging projects separately. They were not created.
7. Decide point-in-time recovery before any production data.
8. Authorise BOMI-IMPL-002 separately if the token-to-session path is to be built.

## 17. Acceptance-readiness recommendation

The local engineering foundation is sound enough to put in front of the owner. History is intact. The required local commands pass. The isolation harness runs as `bomi_app`. Roles, grants, and policies were reviewed. The R2 checks that exist are tested. The Next.js ESLint warning is resolved. Playwright runs on this machine with system Chrome. CI is identified as not run, not as passed. Documents match the implementation. No provider was changed and no critical control was left open inside this package.

Recommendation: **ready for formal owner review**. I recommend acceptance of BOMI-IMPL-001 as the unreleased foundation, with CI left unverified and with VG1-009 and VG1-010 carried forward. I do not mark it accepted.

BOMI-IMPL-002 can be considered for a separate authorisation after that decision. It was not started.

## Verification matrix

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Foundation commit exists and is the ancestor of the report commit | PASS | `git-and-ci.txt` | None |
| Working tree and ignore rules reviewed | PASS | `git-and-ci.txt`, `.gitignore` | None |
| No secrets committed | PASS | Tracked files reviewed | None |
| `bomi_app` is not superuser and does not bypass RLS | PASS | `isolation.txt` | None |
| Forced RLS on the six tenant tables | PASS | `isolation.txt` | None |
| Grants and policies reviewed with the tests | PASS | Policy SQL and isolation log | None |
| Active member reads own rows | PASS | `isolation.txt` | None |
| Cross-tenant read, insert, update, delete denied | PASS | `isolation.txt` | None |
| Missing and suspended actors denied | PASS | `isolation.txt` | None |
| Audit and evidence immutable for `bomi_app` | PASS | `isolation.txt` | None |
| Actor context does not leak across commit or connections | PASS | `isolation.txt` | Keep using transaction-local settings |
| Indirect access does not reveal the other tenant | PASS | Join and `is_active_member` in the harness | None |
| `pnpm test:isolation` as `bomi_app` | PASS | Command exit 0 | None |
| Prisma schema valid and aligned with the six tables | PASS | `pnpm db:validate`, table list in the harness | None |
| Fresh database reconstructed from the SQL | PASS | Isolation setup | None |
| R2 private put, closed credentials, key boundary | PASS | Jest R2 suite | None |
| R2 download, delete, and metadata check | NOT APPLICABLE | Methods are not implemented | Later package |
| Live R2 upload | NOT TESTED | No bucket created, by scope | Do not create one in this package |
| `pnpm` install, typecheck, lint, test, build | PASS | `local-checks.txt` | None |
| Next.js ESLint plugin | PASS | Second web build has no detection warning | None |
| Playwright | PARTIAL | 2 passed locally with system Chrome | Ubuntu Chromium job has not run |
| API health and OpenAPI | PASS | Jest | None |
| Browser bundle free of server secrets | PASS | Jest credential boundary and `.next` search | None |
| GitHub Actions | NOT TESTED | Workflow reviewed only | Owner authorises a private remote, then the workflow is run |
| P00–P21, no P22, P10 dated 29 November 2026 | PASS | Phase and approval registers | None |
| Providers match the approvals | PASS | Decision register and ADRs | Host and region still need a decision |
| $45 treated as production cost | PASS | Cost note now calls it a staging floor | None |
| Live auth path claimed as complete | PASS | Documents say it is not built | None |
| Package marked accepted | NOT APPLICABLE | This report refuses that mark | Owner decision |
