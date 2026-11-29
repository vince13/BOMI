# BOMI-IMPL-001 final verification matrix

Date: 29 November 2026. Statuses are only PASS, FAIL, PARTIAL, BLOCKED, NOT TESTED, or NOT APPLICABLE.

| Requirement | Status | Evidence | Remaining action |
| --- | --- | --- | --- |
| Foundation, session-report, and VG1 commits preserved and ancestral | PASS | `git-status.txt` | None |
| `pnpm install --frozen-lockfile` | PASS | `local-verification.txt` | None |
| `pnpm db:validate` | PASS | `local-verification.txt` | None |
| `pnpm typecheck` | PASS | `local-verification.txt` | None |
| `pnpm lint` | PASS | `local-verification.txt` | None |
| `pnpm test` (Jest, 16 tests) | PASS | `local-verification.txt` | None |
| `pnpm test:isolation` as `bomi_app` | PASS | `isolation.txt` | None. A combined run just before this one failed while extracting Node inside the VM; the rerun passed. |
| Tenant separation, cross-tenant read, insert, update, delete | PASS | `isolation.txt` | None |
| Missing and suspended actors | PASS | `isolation.txt` | None |
| Audit and evidence immutability | PASS | `isolation.txt` | None |
| PUBLIC grants revoked | PASS | `isolation.txt` | None |
| Transaction-local actor context and concurrent connections | PASS | `isolation.txt` | None |
| Indirect access | PASS | `isolation.txt` | None |
| `bomi_app` is NOLOGIN, not superuser, no BYPASSRLS | PASS | `isolation.txt` | None |
| Forced row-level security on the six tables | PASS | `isolation.txt` | None |
| Actor setting is not a verified identity | PASS | Security note and final report | BOMI-IMPL-002, separately authorised |
| R2 key, tenant binding, closed credentials | PASS | Jest in `local-verification.txt` | None |
| R2 download, delete, and database ownership check | NOT APPLICABLE | Not implemented | Required before those operations exist |
| Live R2 upload | NOT TESTED | No bucket, by scope | Do not create one here |
| `pnpm build` (NestJS and Next.js) | PASS | `local-verification.txt`. No Next ESLint-plugin warning. | None |
| Browser bundle secret scan | PASS | Jest credential boundary. Prior `.next` search found no secret values. | None |
| Playwright on this Mac | PASS | `playwright-local.txt`. System Chrome, because bundled Chromium does not support this OS. | None |
| Playwright in the Ubuntu CI browser | BLOCKED | `playwright-ci-browser.txt` | Needs GitHub Actions, or a finished Playwright Linux image pull |
| GitHub Actions executed | BLOCKED | `github-actions.txt` | A private GitHub login and remote. The workflow is pinned and ready. |
| P00–P21, no P22, P10 dated 29 November 2026 | PASS | Phase and approval registers | None |
| Vercel, Supabase, R2 approved; AWS not default | PASS | Decision register | None |
| Fly.io, Resend, monitoring, Supabase region | PASS | Recorded as undecided | Owner decisions later |
| No paid project, production deploy, or live data | PASS | Repository and this session | None |
| Recovery point and recovery time defined | NOT APPLICABLE | `docs/operations/backup-and-recovery.md` states they are not chosen | Owner, before production |
| Package formally accepted | NOT APPLICABLE | This work does not accept it | Owner |
