# BOMI engineering session report

Report ID: BOMI-IMPL-001-R1
Date: 29 November 2026
Agent: Cursor coding agent
Repository: local `bomi-platform`, no remote yet
Work package: BOMI-IMPL-001 — Project reconstruction and engineering foundation
Session status: implemented and verified locally on the items listed below. Not accepted.

## 1. Executive summary

The planning series is consolidated. P02, P05, and P10 are recorded as approved on 29 November 2026. P10 is no longer described as deferred. The infrastructure direction is Vercel, Supabase, and Cloudflare R2. AWS is not a default.

The repository now contains a Next.js application, a NestJS API, Prisma's view of the tenant tables, reviewed SQL for row-level security, and the checks that were actually run. No cloud project was created. No client data was loaded. The package is not accepted.

## 2. Phase and approval register

Authoritative copies:

- `docs/implementation/phase-register.md`
- `docs/implementation/approval-register.md`

P00–P21 remain the whole planning series. There is no P22.

## 3. P10 approval

Construction Industry Blueprint is approved by the owner on 29 November 2026. That date is not backdated. The blueprint is part of the product architecture. This package does not implement the Construction module.

## 4. Architecture and technology

- `docs/architecture/system-context.md`
- `docs/architecture/technology-register.md`
- `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md`

## 5. Provider decisions

| Decision                   | State                                                      |
| -------------------------- | ---------------------------------------------------------- |
| Vercel for Next.js         | Approved. Not deployed                                     |
| Supabase Postgres and Auth | Approved. Not provisioned                                  |
| Cloudflare R2              | Approved. Adapter written. Bucket not created              |
| AWS as a default           | Removed                                                    |
| NestJS host                | Fly.io in Johannesburg recommended. Pending owner approval |
| Queue                      | Supabase Queues selected. Not activated                    |
| Email                      | Resend recommended. Pending owner approval. Not integrated |
| OpenTelemetry              | Approved as the standard. No destination purchased         |
| Monitoring product         | Pending                                                    |

ADRs: `docs/decisions/README.md` (ADR-001 to ADR-015).

## 6. Repository structure

Monorepo matching the useful part of the P19 tree. Empty industry module folders were not created. Conversation exports are in `docs/project-history/source/`.

| Path                               | What it is                                  |
| ---------------------------------- | ------------------------------------------- |
| `apps/web`                         | Next.js PWA foundation                      |
| `apps/server`                      | NestJS API foundation                       |
| `packages/permissions`             | Tenant selection rule                       |
| `packages/contracts`               | Shared response types                       |
| `packages/validation`              | Request schema                              |
| `packages/design-system`           | Working colour tokens, not a finished brand |
| `database`                         | Prisma schema, reviewed SQL, policies       |
| `docs`                             | Registers, ADRs, evaluations                |
| `.github/workflows/foundation.yml` | CI definition. Not executed on GitHub       |

## 7. Engineering foundations

Completed and present in the tree: TypeScript, pnpm workspaces, ESLint, Prettier, Jest, Playwright config, Bruno health collection, Docker Compose for local Postgres, server Dockerfile, OpenAPI on the Nest process, web manifest.

Not done: a live Supabase project, a Vercel deployment, a published container, a queue worker, email sending.

## 8. Database and row-level security

Tables: tenants, user accounts, memberships, organisations, audit events, evidence metadata.

`bomi_app` cannot bypass row-level security and cannot update or delete audit or evidence rows.

Verified: the reviewed SQL was applied to Postgres 16 and the four isolation assertions passed. See section 13 for how that run was executed. Prisma schema validation passed.

## 9. R2

`R2ObjectStorage` builds a private put, refuses a key outside the tenant prefix, and fails closed when credentials are missing. The S3 client is pointed at the R2 endpoint in `create-r2-storage.ts`. No bucket was created and no upload was sent.

## 10. Vercel

Instructions are in `infrastructure/deployment/vercel.md`. No project exists. Hobby is recorded as ineligible because it is non-commercial.

## 11. Backend hosting

Recommend Fly.io, Johannesburg, for the NestJS API and worker. Do not host the API as a Vercel function. Do not provision Fly.io until you approve ADR-002. Detail: `docs/operations/backend-hosting-evaluation.md`.

## 12. Queue and email

Supabase Queues is suitable because the message can commit with the business change. Resend is the recommended email provider and is not integrated. Detail is in `docs/operations/`.

## 13. Security measures and test results

Jest, executed: 5 suites, 13 tests, all passed. They cover tenant selection, the refusal to treat a tenant id as a login, R2 key rules, the absence of server secrets in `apps/web/src`, and `GET /health` plus the OpenAPI document.

Row-level security, executed inside Postgres 16: an active member sees one organisation, a cross-tenant insert is rejected, an audit update is rejected, and a missing or suspended actor sees nothing. Result: `tenant isolation sql: passed`.

The Node runner `pnpm test:isolation` was not executed. Colima published port 54329 inside the VM and the Mac received connection refused, so the script could not open a connection. The same SQL files were applied with `psql` inside the database container instead. GitHub Actions is written to run the Node runner. That workflow has not run, because there is no remote.

Playwright, executed: 2 tests passed in Chromium via the Chrome already installed on this Mac. Playwright's own Chromium build does not support this machine's macOS, so the bundled browser was not installed. The Ubuntu CI job that installs Playwright's Chromium has not run.

## 14. Build and CI

Executed locally:

- `pnpm db:validate` — Prisma schema valid (Prisma 6.19.3).
- `pnpm typecheck` — passed.
- `pnpm lint` — passed.
- `pnpm test` — passed, counts above.
- `pnpm build` — NestJS `tsc` passed. Next.js 15.5.29 production build passed. Routes: `/`, `/api/health`, `/manifest.webmanifest`.

Not executed: GitHub Actions, CodeQL, Dependabot. The workflow files exist.

Node used for the local runs: 24.20.0. pnpm: 10.15.0.

## 15. Cost estimates

Nothing was purchased. The written estimate is `docs/operations/cost-estimates.md`. The subscription floor for a staging-only pilot is about $45 a month before tax (Vercel Pro $20 and Supabase Pro $25). Production is extra and is not authorised. Several usage charges are unknown until measured.

## 16. Unresolved decisions

These need you. A recommendation is not an approval.

1. Approve or reject Fly.io as the NestJS host.
2. Approve or reject Resend.
3. Choose a monitoring destination when staging exists. OpenTelemetry stays.
4. Approve creation of the first paid staging projects (Vercel Pro, Supabase Pro, an R2 bucket). Nothing is created until then.
5. Decide on point-in-time recovery before any production data.
6. Confirm the Supabase region at the moment the project is created, next to the API region.

## 17. Known risks and limitations

- `bomi_app` can impersonate a user if someone holds its password and can open a session. The password must stay on the server, and Postgres must not be exposed to the public internet.
- The API does not yet open that database session. Health is the only HTTP route. Authorisation is a tested function, not a live login.
- Daily Supabase backups, once a Pro project exists, can lose up to a day. That is acceptable only for synthetic data.
- The visual tokens are a working baseline, not an approved brand.
- This Mac could not install Playwright's Chromium. CI still expects to install it on Ubuntu.
- Next.js printed a warning that the ESLint config does not include the Next.js plugin. The build still completed.

## 18. Files

The commit contains the monorepo, the documentation, and the three conversation PDFs under `docs/project-history/source/`. Generated output (`node_modules`, `dist`, `.next`) is not committed.

## 19. Git commit

Recorded after the commit is created. See the following line once it is filled in.

Foundation commit: a2a348ac679c8a9fd006eb9fc9ebcd8ec27a0518

The machine had no git author configured. That commit used a one-shot author, "BOMI engineering agent", and did not change git configuration. This report file is updated in the following commit so the hash above can be stored.

## 20. Recommended next package

BOMI-IMPL-002 — wire the tested tenant rule to a real database session.

Locally, that means the API verifies a Supabase-shaped token, sets `bomi.user_account_id` inside one transaction, and reads memberships as `bomi_app`. It does not require a paid cloud project.

Creating the Supabase, Vercel, R2, and API-host projects waits for the approvals in section 16. Food & Beverage still waits until this tenant path is in place.

Do not mark this package accepted from this report.

## 21. Verification addendum

Added 29 November 2026 during BOMI-IMPL-001-VG1. Sections 1–20 are the original session record. They are unchanged.

Section 13 was accurate for that session. `pnpm test:isolation` had not run. The SQL had been applied with `psql`, and the result string was `tenant isolation sql: passed`. That manual run is not the automated harness.

The later verification did run `pnpm test:isolation`. It passed as `bomi_app`. The Next.js ESLint warning in section 17 was removed in that same verification. The Johannesburg wording in sections 5 and 11 was the recommendation at the time. The hosting note now says the region is not chosen, because Supabase has no African region. Fly.io is still not approved.

The verification report is `docs/implementation/BOMI-IMPL-001-verification-report.md`. The package is still not accepted.

## 22. Closure pointer

BOMI-IMPL-001-VG2 is recorded in `docs/implementation/BOMI-IMPL-001-final-closure-report.md`. Sections 1–21 stay as they were. The package is still not accepted.

## 23. Later acceptance pointer

Added 30 November 2026. Sections 1–22 stay as they were.

The owner later accepted BOMI-IMPL-001, and on the same date accepted BOMI-IMPL-002 at `df4b8d789a9cda78ade696f519bfae61ed529688`. The current package list and the next specification are in `implementation-register.md`. This section does not rewrite the earlier recommendation.
