# BOMI-IMPL-018 — Milestone 1 verification report

**Date:** 10 December 2026  
**Package:** Tenant activation and access administration  
**Authority:** [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md) steps **1.01–1.19**  
**Decisive test:** **M0** — new tenant → activate → admin → staff + grants in PWA paths → core ops without ad hoc SQL/grant scripts.

## Hosted completion addendum (recorded 12 December 2026)

The original report below was written **before** hosted DDL and owner acceptance. It is retained as historical text; the following supersedes its open items.

| Item                                                 | Recorded outcome                                                                                                                                                                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosted migrations                                    | **0019 + 019 RLS, 0020, 0021 applied 10 Dec 2026** via `HOSTED_EXECUTION_APPROVED=1` bundle — [`BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md`](./BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md)                                                                             |
| Postflight                                           | `impl_018_postflight_ok`; reconcile `impl_018_ddl_head=COMPLETE`, `next_apply=null`                                                                                                                                                                                            |
| Owner acceptance                                     | **Accepted 10 December 2026** — [`BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`](./BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md). This report does **not** re-sign; the owner row below remains blank on purpose                                                               |
| Independent re-verification (read-only, 12 Dec 2026) | `onboarding_activation_outcomes` present; RLS + FORCE RLS; 2 policies; `bomi.provision_tenant_login_membership` and `bomi.onboarding_activation_grant_allowed` executable by `bomi_app`; pilot outcome row `1bc7f7d2-…` / business `25aec17c-…`; activation audit rows present |
| Migration evidence index                             | [`BOMI-MIGRATION-REGISTER-001.md`](./BOMI-MIGRATION-REGISTER-001.md) (authoritative checks: `hosted-impl-018-reconcile.mjs`)                                                                                                                                                   |

Historical statements below that say “Owner acceptance NOT YET”, “1.02 Partial”, or “hosted DB not on 0021” are **superseded**; do not use them as current status.

---

## Executive summary

| Verdict                      | Detail                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Engineering verification** | **PASS** — all automated suites green on 10 December 2026 (see [test results](./BOMI-IMPL-018-TEST-RESULTS.md)).                                                                            |
| **M0**                       | **PASS** — disposable Postgres through migration **0021**, full HTTP spine in one Jest case.                                                                                                |
| **PWA (IMPL-018)**           | **PASS** — 10/10 Playwright tests against launch-spine UI with contract mock API.                                                                                                           |
| **Onboarding regression**    | **PASS** — 16/16 Playwright tests (optional bundle flag); no regressions observed in Stage 1 flows used before activation.                                                                  |
| **Owner acceptance**         | **ACCEPTED 10 December 2026** — [`BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`](./BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md). Hosted DDL and postflight recorded in the addendum above. |

Milestone 1 is **code-complete, hosted-applied and owner-accepted**. Tracker **1.02** is **COMPLETE** (hosted apply recorded above). Hosted grant revoke and the authenticated production PWA remain **M6** items 6.34/6.23, not Milestone 1 gaps.

---

## Per-step evidence (tracker 1.01–1.19)

### 1.01 — Activation design

| Field        | Value                                                            |
| ------------ | ---------------------------------------------------------------- |
| Status       | **Complete**                                                     |
| Artefacts    | `docs/implementation/BOMI-IMPL-018.md`, `BOMI-IMPL-018-SCOPE.md` |
| Verification | Design reflected in activation service, API routes, and M0 flow  |

### 1.02 — Activation API + migrations

| Field           | Value                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Status          | **Complete — hosted applied 10 Dec 2026** (disposable also complete)                                                              |
| API             | `POST /api/v1/onboarding/:id/activate` — exercised in M0 HTTP test                                                                |
| Migrations      | `database/migrations/0019_onboarding_activation.sql`, `0020_tenant_member_provision.sql`, `0021_onboarding_activation_grants.sql` |
| Disposable      | Included in `mvp-m0-fresh-tenant-bootstrap.mjs`                                                                                   |
| Hosted evidence | `HOSTED_EXECUTION_APPROVED=1` bundle → 0019+019, 0020, 0021; `impl_018_postflight_ok`; reconcile head COMPLETE                    |

### 1.03 — Bootstrap admin grants

| Field          | Value                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Status         | **Complete**                                                                                                                                |
| Implementation | `onboarding-activation.ts` — role templates via `applyRoleTemplateGrants`; session flags + `0021` RLS helpers for activation-only bootstrap |
| Verification   | M0: grants list non-empty after activate; access-grants GET after staff/template apply                                                      |

### 1.04 — Onboarding UI: Activate

| Field  | Value                                                                                |
| ------ | ------------------------------------------------------------------------------------ |
| Status | **Complete**                                                                         |
| UI     | Review page activate control when approved + `access.manage_grants`                  |
| Test   | Playwright: `1.04/1.05 — approved session shows activate control and lifecycle copy` |

### 1.05 — Lifecycle labels in UI

| Field  | Value                                                                                  |
| ------ | -------------------------------------------------------------------------------------- |
| Status | **Complete**                                                                           |
| Test   | Same Playwright case; onboarding regression includes lifecycle / in_progress labelling |

### 1.06 — Access admin page

| Field  | Value                                                                     |
| ------ | ------------------------------------------------------------------------- |
| Status | **Complete**                                                              |
| Route  | `/management/access`                                                      |
| Test   | Playwright `1.06 — access admin page renders grants catalogue and tables` |

### 1.07 — List users, scopes, grants

| Field  | Value                                                              |
| ------ | ------------------------------------------------------------------ |
| Status | **Complete**                                                       |
| APIs   | Organisation directory + grants catalogue (proxied from PWA)       |
| Test   | Playwright `1.07 — organisation nodes and directory users visible` |

### 1.08 — Create / revoke grants

| Field  | Value                                                                          |
| ------ | ------------------------------------------------------------------------------ |
| Status | **Complete**                                                                   |
| Test   | Playwright `1.08 — create access grant posts to proxy` (POST captured on mock) |

### 1.09 — Module access grants UI

| Field  | Value                                                                    |
| ------ | ------------------------------------------------------------------------ |
| Status | **Complete**                                                             |
| Test   | Playwright `1.09 — module access grant form available at business scope` |

### 1.10 — Effective permissions preview

| Field  | Value                                                                                 |
| ------ | ------------------------------------------------------------------------------------- |
| Status | **Complete**                                                                          |
| Test   | Playwright `1.10`; M0 HTTP GET `directory/effective-permissions` after template apply |

### 1.11 — Grant audit visibility

| Field  | Value                                                         |
| ------ | ------------------------------------------------------------- |
| Status | **Complete**                                                  |
| Test   | Playwright `1.11 — grant audit slice visible with audit.read` |

### 1.12 — Role templates (data)

| Field  | Value                                                      |
| ------ | ---------------------------------------------------------- |
| Status | **Complete**                                               |
| Source | `role-templates.ts` + API catalogue                        |
| Test   | Playwright `1.12/1.13 — role template catalogue and apply` |

### 1.13 — Apply template UI

| Field  | Value                                                             |
| ------ | ----------------------------------------------------------------- |
| Status | **Complete**                                                      |
| Test   | Same as 1.12; M0 applies `business_fb_kitchen_operator` over HTTP |

### 1.14 — Link login ↔ workforce

| Field     | Value                                                          |
| --------- | -------------------------------------------------------------- |
| Status    | **Complete**                                                   |
| Migration | `0020` member provisioning / link fields                       |
| Test      | Playwright people page; M0 creates member with `userAccountId` |

### 1.15 — Invite initial administrator

| Field  | Value                                                               |
| ------ | ------------------------------------------------------------------- |
| Status | **Complete**                                                        |
| Test   | Playwright `1.14–1.16` invite form posts to mock tenant-invite path |

### 1.16 — Customer admin adds staff

| Field  | Value                                                                       |
| ------ | --------------------------------------------------------------------------- |
| Status | **Complete**                                                                |
| Test   | Playwright staff onboarding section; M0 workforce member + employment POSTs |

### 1.17 — Fresh-tenant bootstrap script

| Field        | Value                                                |
| ------------ | ---------------------------------------------------- |
| Status       | **Complete**                                         |
| Script       | `scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs` |
| Verification | Invoked automatically by M0 step in bundle           |

### 1.18 — M0 automated test

| Field  | Value                                                                                                                                                                            |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status | **Complete**                                                                                                                                                                     |
| Spec   | `apps/server/test/m0-launch-spine-http-database.spec.ts`                                                                                                                         |
| Flow   | Create onboarding → submit → approve → **activate** → business visible → workforce member → employment → role template → effective permissions → department → access grants list |

### 1.19 — IMPL-018 handback

| Field     | Value                                                                                                                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status    | **Complete (engineering)**                                                                                                                                                                               |
| Artefacts | This report, [BOMI-IMPL-018-TEST-RESULTS.md](./BOMI-IMPL-018-TEST-RESULTS.md), [BOMI-IMPL-018-HANDBACK-001.md](./BOMI-IMPL-018-HANDBACK-001.md), bundle script `run-impl-018-milestone-verification.mjs` |
| Owner     | Review checklist in handback; acceptance not recorded                                                                                                                                                    |

---

## M0 narrative (what was proven)

The M0 test exercises the **launch spine** end-to-end on a database that matches production schema through **0021**:

1. **Tenant-scoped onboarding draft** with activation bootstrap admin user in draft content.
2. **Workflow:** submit → approve (operator JWT) → **activate** (creates business node, applies bootstrap grants).
3. **Organisation read** confirms the new business in the catalogue.
4. **Workforce:** create member linked to a user account, create employment at business scope.
5. **Access administration:** apply F&B kitchen operator template; effective permissions include operational codes.
6. **Core ops touchpoint:** create a department (structure API) without SQL.
7. **Grants visibility:** access-grants list returns persisted rows.

This satisfies the tracker question: _“New tenant → activate → admin → staff + grants in PWA → core ops without SQL/grant scripts?”_ at the **HTTP + database** layer. The Playwright suite proves the **same capabilities in the PWA** against a deterministic mock backend (contract tests).

---

## Engineering fixes that enabled green runs (summary)

These were required during Milestone 1 implementation and are now covered by tests:

| Area                  | Issue                                                | Resolution                                                              |
| --------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| M0 identifiers        | Invalid UUID characters broke Postgres               | `mvp-m0-ids.mjs` hex-valid UUIDs                                        |
| JWT                   | M0 HTTP test auth failures                           | Full HS256 tokens aligned with test env iss/aud                         |
| Activation grants     | Wrong-table inserts / RLS blocks                     | `applyRoleTemplateGrants`, migration **0021**, session activation flags |
| Workforce scope       | `scope_id` NOT NULL at tenant for workforce codes    | `anchorBusinessScopeId` in grant resolution                             |
| Playwright            | Wrong login surface, port conflicts, strict locators | Operator login URL, `freePort()`, tightened selectors                   |
| Onboarding regression | Stale approve UX assumptions                         | Revision picker + lifecycle copy updates                                |

---

## Coverage matrix

| Layer               | Tool                  | Count  | Maps to                                                      |
| ------------------- | --------------------- | ------ | ------------------------------------------------------------ |
| Unit                | Jest                  | 3      | Grant table routing + scope anchoring (activation/bootstrap) |
| Integration         | Jest + Docker DB      | 1      | M0 full spine                                                |
| PWA E2E             | Playwright impl-018   | 10     | Tracker 1.04–1.16 + hub                                      |
| PWA E2E             | Playwright onboarding | 16     | IMPL-017 Stage 1 guardrail                                   |
| **Total automated** |                       | **30** |                                                              |

**1.01–1.03** are primarily design + DB/API; evidence is M0 + migrations in bootstrap script, not separate Playwright cases.

---

## Residual risks and out-of-scope items

| Risk                            | Mitigation / next step                                                     |
| ------------------------------- | -------------------------------------------------------------------------- |
| ~~Hosted DB not on 0021~~       | **Resolved 10 Dec 2026** — applied and postflighted; pilot activation PASS |
| Playwright vs live API          | IMPL-018 PWA tests use mock API; M0 validates real Nest + Postgres         |
| Invite email                    | Depends on Supabase env on Render                                          |
| R9, RES-1–8, `authority_limits` | Unchanged deferred/open per tracker §C                                     |
| D Sams production tenant        | Milestone 2                                                                |

---

## Recommendation (historical — superseded)

The steps below were the pre-hosted recommendation. They are retained for history; hosted apply, handback and Milestone 1 acceptance are complete (see addendum), and Milestone 2 proceeded.

1. ~~**Owner:** Apply **0019**, **0020**, **0021** on staging/production pooler; run one manual activate on a non-production onboarding session.~~ — done 10 Dec 2026.
2. ~~**Owner:** Sign handback checklist~~ — accepted via `BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`.
3. ~~**Engineering:** Begin Milestone 2 once hosted SQL is confirmed.~~ — Milestone 2 completed and accepted 10 Dec 2026.

**CI suggestion:** Run `pnpm test:m0` on Linux runners with Docker; run Playwright impl-018 on agents with Chrome and `PLAYWRIGHT_CHROME=chrome` where needed.

---

## Sign-off (owner)

| Role          | Name                   | Date        | Accept / exceptions                                                                                                         |
| ------------- | ---------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Project owner | —                      | 10 Dec 2026 | **Accepted separately** in `BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md` (not signed on the owner’s behalf in this report) |
| Engineering   | Automated verification | 10 Dec 2026 | PASS (automated); hosted addendum recorded 12 Dec 2026                                                                      |
