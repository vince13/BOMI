# BOMI-IMPL-018 — Engineering handback (step 1.19)

**Date:** 10 December 2026  
**Package:** Tenant activation and access administration (Milestone 1)  
**Tracker:** [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md)

## Status

**OWNER-ACCEPTED (Milestone 1, 10 December 2026).** See `BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`.

Engineering considers Milestone 1 **code-complete** pending:

1. ~~Owner application of hosted SQL `0019` / `019`, `0020`, `0021` on production Postgres.~~ **Done** — see [BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md](./BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md).
2. Owner sign-off on this handback and the verification report.

## Delivered scope (tracker 1.01–1.18)

| Area | Artefacts |
|------|-----------|
| Design & activation | `BOMI-IMPL-018.md`, migrations `0019`, `0021`, activation service + API |
| PWA | `/onboarding/.../review` activate, `/management/access`, `/management/people` |
| Grants & templates | Role templates, module grants, effective preview, audit slice |
| People | Invites (`0020`), staff onboarding, member link |
| Disposable M0 | `mvp-m0-fresh-tenant-bootstrap.mjs`, `m0-launch-spine-http-database.spec.ts` |

## Verification (automated)

| Command | Purpose |
|---------|---------|
| `pnpm test:impl-018` | Bundle: unit + M0 HTTP + IMPL-018 Playwright (10 tests) |
| `node scripts/database/run-impl-018-milestone-verification.mjs --with-onboarding-pwa` | Above + IMPL-017 onboarding regression (16 tests); **30** total |
| `pnpm test:m0` | Disposable Docker + M0 Jest only |
| `pnpm test:impl-018:pwa` | Playwright launch-spine PWA (`PLAYWRIGHT_CHROME=chrome` on mac13) |

Detailed results: [BOMI-IMPL-018-TEST-RESULTS.md](./BOMI-IMPL-018-TEST-RESULTS.md)  
Outcome report: [BOMI-IMPL-018-MILESTONE-1-VERIFICATION-REPORT.md](./BOMI-IMPL-018-MILESTONE-1-VERIFICATION-REPORT.md)

## Hosted apply (owner)

Run on **production/staging** pooler admin URL (`DATABASE_ADMIN_URL`), in order:

```bash
HOSTED_EXECUTION_APPROVED=1 node scripts/database/hosted-impl-018-apply-bundle.mjs
# or individual apply scripts (each requires HOSTED_EXECUTION_APPROVED=1)
```

Confirm with `node scripts/database/hosted-migration-head-check.mjs` when wired for `0021`.

## Deferred-scope reconciliation (register hygiene)

| Item | This package |
|------|----------------|
| Public self-registration | Still deferred (customer auth invite-only). |
| `authority_limits` enforcement | Still deferred. |
| R9 hosted verification | Still open (IMPL-014 residual). |
| P10 C5–C12 / full industry depth | Still deferred. |
| D Sams production tenant | Milestone 2 (not this package). |

No new deferrals. No change to accepted IMPL-003–017 boundaries.

## Owner review checklist

- [x] Hosted migrations `0019`, `0020`, `0021` applied and smoke-tested (pilot tenant `a0190180-…`, not assurance / D Sams) — evidence doc.
- [ ] Supabase `SUPABASE_URL` + service role on API for tenant invites (if using email invites).
- [ ] Review verification report and accept or record exceptions.
- [ ] Proceed to Milestone 2 (D Sams tenant row) when ready.

## Residual risks

- **Activation grants:** `0021` allows workflow approver to bootstrap business-scoped operational grants during activation only (session flags). Routine grant administration unchanged.
- **Tenant bootstrap template:** `workforce.*` codes anchor to the new business node during activation (`anchorBusinessScopeId`).
- **Playwright:** macOS 13 requires `PLAYWRIGHT_CHROME=chrome` (documented in config comments).