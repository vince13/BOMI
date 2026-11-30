# BOMI-IMPL-001 final verification matrix

Updated 30 November 2026. Statuses are only PASS, FAIL, PARTIAL, BLOCKED, NOT TESTED, or NOT APPLICABLE. Earlier files are retained.

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Foundation, session-report, and VG1 commits preserved and ancestral | PASS | `git-status.txt` | None |
| `pnpm install --frozen-lockfile` | PASS | `local-verification-corrected.txt`. The earlier sequence is `local-verification.txt`. | None |
| `pnpm db:validate` | PASS | `local-verification-corrected.txt` | None |
| `pnpm typecheck` | PASS | `local-verification-corrected.txt` | None |
| `pnpm lint` | PASS | `local-verification-corrected.txt` | None |
| `pnpm test` (Jest, 16 tests) | PASS | `local-verification-corrected.txt` | None |
| `pnpm test:isolation` as `bomi_app` | PASS | `isolation-node-container.txt`. Earlier container-install failure remains in `local-verification.txt`. | None |
| Tenant separation, cross-tenant read, insert, update, delete | PASS | `isolation-node-container.txt` | None |
| Missing and suspended actors | PASS | `isolation-node-container.txt` | None |
| Audit and evidence immutability | PASS | `isolation-node-container.txt` | None |
| PUBLIC grants revoked | PASS | `isolation-node-container.txt` | None |
| Transaction-local actor context and concurrent connections | PASS | `isolation-node-container.txt` | None |
| Indirect access | PASS | `isolation-node-container.txt` | None |
| `bomi_app` is NOLOGIN, not superuser, no BYPASSRLS | PASS | `isolation-node-container.txt` | None |
| Forced row-level security on the six tables | PASS | `isolation-node-container.txt` | None |
| Actor setting is not a verified identity | PASS | Security note and final report | BOMI-IMPL-002, separately authorised |
| R2 key, tenant binding, closed credentials | PASS | Jest in `local-verification-corrected.txt` | None |
| R2 download, delete, and database ownership check | NOT APPLICABLE | Not implemented | Required before those operations exist |
| Live R2 upload | NOT TESTED | No bucket, by scope | Do not create one here |
| `pnpm build` (NestJS and Next.js) | PASS | `local-verification-corrected.txt`. No Next ESLint-plugin warning. | None |
| Browser bundle secret scan | PASS | Jest credential boundary. Prior `.next` search found no secret values. | None |
| Playwright on this Mac | PASS | `playwright-local.txt`. System Chrome. This is not the CI browser. | None |
| Playwright in the Linux CI image | PASS | `playwright-ci-image.txt`. 2 passed inside `mcr.microsoft.com/playwright:v1.65.1-noble`. Interrupted pulls remain in `playwright-ci-browser.txt`. | GitHub's Ubuntu job has not run |
| GitHub Actions executed | BLOCKED | `github-actions-recheck.txt` | No GitHub CLI, token, or remote. Not a local-test result. |
| P00–P21, no P22, P10 dated 29 November 2026 | PASS | Phase and approval registers | None |
| Vercel, Supabase, R2 approved; AWS not default | PASS | Decision register | None |
| Fly.io, Resend, monitoring, Supabase region | PASS | Recorded as undecided | Owner decisions later |
| No paid project, production deploy, or live data | PASS | Repository and this session | None |
| Recovery point and recovery time defined | NOT APPLICABLE | `docs/operations/backup-and-recovery.md` states they are not chosen | Owner, before production |
| Package formally accepted | NOT APPLICABLE | This work does not accept it | Owner |
