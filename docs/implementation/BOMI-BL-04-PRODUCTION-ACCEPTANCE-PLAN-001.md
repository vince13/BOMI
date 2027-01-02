# BOMI — BL-04 Production Acceptance Plan

**Document ID:** `BOMI-BL-04-PRODUCTION-ACCEPTANCE-PLAN-001`  
**Date (UTC):** 2027-01-02  
**Status:** **PREPARED — AWAITING OWNER APPROVAL. NOT EXECUTED.**  
**Programme:** Company Identity, Business Activities and Lifecycle — BL-04  
**Owner Decision Input:** BL-04 local acceptance accepted; local acceptance commit `f32c0a8`.

---

## 1. Production Baseline & Release Decision

| Item | Accepted Baseline | Plan Treatment |
|---|---|---|
| Runtime application | Commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | **Do not change.** BL-04 changed only tests, test runner/harness and documentation; no application/runtime code changed. |
| Database | Migrations through `0098` (`database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql`) | **Do not migrate.** BL-04 introduced no migration. Hosted state must remain through `0098`; unrelated local App Hub `0099`/`010`/`040` are not part of BL-04 and must not be applied. |
| Existing services | Render `bomi-api` deploy `dep-dcs50j3ncjis73cdldt0`; Vercel `bomi-web` deploy `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ` | **Do not redeploy, reconfigure, or change credentials/env.** Existing accepted deployments are the verification target. |
| GitHub `main` | `57b9337` (docs-only BL-03 closure; subject to completion of CI checks) | Verify CI conclusion; **no BL-04 code/docs push is required for production acceptance**. BL-04 local commits `f32c0a8` and this plan remain local until separately approved. |
| BL-04 local acceptance | `f32c0a8` (G1–G8 PASS on disposable PG16.16/PG17.12) | Engineering acceptance evidence; superseded only for production confirmation by this plan. |

**Conclusion:** **No application deployment and no database migration are necessary for BL-04 production acceptance.** If production checks expose a genuine runtime defect, stop, retain evidence, and submit a separate remediation/release approval request; do not hotfix or migrate under this plan.

---

## 2. Reuse of the BL-04 Integrated Suite

The local BL-04 Jest suite (`apps/server/test/bl-04-company-identity-lifecycle-e2e-http-database.spec.ts`) **must not be run unchanged against hosted production**. It:
- starts an in-process NestJS server against a disposable PostgreSQL schema;
- applies/creates local roles (`bomi_login`, worker roles), fixtures and direct admin SQL (`session_replication_role = replica`);
- seeds new tenants, legal entities, businesses, users, grants and storefront credentials; and
- includes destructive/disposable fixture setup.

**Reuse approach:** preserve the local suite as G1–G8 engineering evidence, and implement one controlled production verifier mirroring its G1–G6 assertion matrix using live Render API, live Vercel PWA, and read-only/controlled hosted SQL. It will run in two explicitly separated modes:
- **`--read-only`** — default; only GET/HEAD requests and `BEGIN READ ONLY` SQL. Safe baseline verification.
- **`--controlled-write`** — **only after separate owner execution approval**; writes restricted by hard-coded allowlists to existing disposable fixture tenants/records, with mandatory restoration/cleanup in `finally`.

Existing accepted production evidence (`BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`, `BOMI-BL-03-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`) and read-only/controlled patterns from `scripts/hosted/ci-03-staging-acceptance.mjs`, `mb-wp09-staging-acceptance.mjs`, `mb-wp11-staging-audit-and-acceptance.mjs` may inform assertions; **no existing hosted script will be run blindly** because some contain write paths.

---

## 3. Fixtures, Allowlists & Safety Guardrails

### 3.1 Allowed verification fixtures (existing disposable tenants only)

| Fixture | IDs | Use |
|---|---|---|
| **Pooler Rehearsal Tenant A** | tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`; business `Hosted Assurance Business` `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`; storefront `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` | Public storefront/recruitment lifecycle gating, business suspend/reactivate, tenant suspend/recovery, temporary recruitment fixture, temporary access-grant revocation. |
| **IMPL-018 Pilot Activation Tenant (disposable)** | tenant `a0190180-0000-4000-8000-000000000001`; `Pilot Hosted` `25aec17c-314a-4fbc-af08-ac812461a21b`; sibling `BL-01 Model A Verify Ops (disposable)` `307ba7bd-4fa1-4551-99d3-0f581dd95eff`; dedicated archived business `BL01 Model A 20270101231346` `04a8ca3c-f33b-47db-ad70-87c65bdba723`; legal entity `2ec7ed74-32ba-4c27-9906-d98942aa6830`; brand `c6e8555a-f38d-4e44-94dc-3d3e38536cc8` | Reversible tenant/LE/business/brand profile edits, CI-03 activity cycle, sibling continuity, terminal-archive read/negative checks. |
| **Model B independent disposable tenant** | `8d6fb300-b666-4dfe-b4f6-79f8423d7fbc` (provisioned in accepted BL-01 production verification) | Read-only bootstrap-grant, isolation, and operational-continuity checks while host Tenant A is suspended. **No new tenant provisioning and no new business creation in production.** |
| **Cross-tenant negative fixture** | Hosted Assurance Tenant B `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb`; operator subject `dddddddd-dddd-4ddd-8ddd-dddddddd0004` | Read-only/negative cross-tenant isolation checks only (no writes). |
| **Protected live customers** | D Sams tenant `b98b020f-3696-4309-bf8d-30870d0890fa` (business `4f7342ef-3379-48dc-94df-ec7c6329c752`, Acme `283da677-d491-4140-895e-de6eee730f46`) | **Strictly read-only + before/after snapshot parity across all 206 tenant-bearing public tables.** Zero writes; zero test fixtures. |

### 3.2 Hard guardrails
- Verifier refuses any tenant/business ID outside the allowlist above; refuses D Sams/Acme/unknown IDs as write targets.
- Unique run stamp (`bl04-prod-<UTC>`), sanitized evidence only (no JWTs, DB URLs, signing secrets, passwords, or full customer PII).
- Preflight snapshots: fixture tenant/business/LE/brand profiles, activations, grants, storefront/opening/application counts; D Sams/Acme all-table hashes; Render/Vercel build identity; migration ledger.
- Any unexpected baseline drift, failed cleanup, or D Sams/Acme snapshot change = **FAIL and stop**.
- `DSams Oven & Table/`, `zList/` untouched throughout.

---

## 4. Phase A — Read-Only Verification (No Production Records Modified)

All checks below use **GET/HEAD only** and read-only SQL (`BEGIN READ ONLY`). No POST/PATCH/PUT/DELETE and no SQL DML.

| Check ID | Check | Pass Criterion | Evidence |
|---|---|---|---|
| **A0-1** | Release identity | Render `/health` `200` and `/health/grant-routing` `buildCommit = f1995e1...`; Vercel `/api/health` `200` and existing deployment metadata commit `f1995e1...`; GitHub `main` `57b9337` CI complete/green (or recorded separately if still running). | JSON health/build evidence, deploy IDs, GitHub CI status. |
| **A0-2** | Hosted DB baseline | Migrations through `0098` present; `0099`/App Hub objects absent; 107 permissions unchanged; lifecycle functions/ACLs/FORCE RLS preserved. | Read-only migration/catalog/RLS query results. |
| **A1-1** | BL-01 Model A persisted outcome | Disposable completion fixtures exist: `BL01 Model A 20270101231346` archived; `BL-01 Model A Verify Ops` active; `Pilot Hosted` active; expected model-A activation/audit records present. | Read-only SQL + `GET /business-activations`, `/onboarding` snapshots. |
| **A1-2** | BL-01/BL-02 Model B bootstrap & isolation | Existing independent tenant `8d6fb300...` visible only to authorised owner; bootstrap permissions include `access.manage_grants`, `workflow.read`, `workflow.submit`, and **not** `workflow.approve`; host tenant cannot see Model B records. | `GET /tenants`, `/operational/effective-permissions`, `/auth/operating-contexts`; read-only SQL. |
| **A2-1** | Switching & profile reads | Fixture operator contexts include active businesses and exclude archived/suspended records; `/auth/session` returns expected tenant/business/status; tenant/LE/business/sub-node GETs and `/organisation/profile-history` return current accepted state. | API status/body summaries. |
| **A2-2** | PWA read-only smoke | Authenticated disposable operator session loads `/management/organisation` and business switcher; protected route without session redirects `307`; no console/page errors. | Browser check result + screenshot path (local, sanitized). |
| **A3-1** | BL-03 lifecycle previews & public baseline | Tenant A business preview `active→suspended` returns counts; IMPL-018 sibling preview and archived fixture preview (`04a8ca3c`, `targetStatus=active`) report terminal `transitionAllowed: false`; signed public storefront/recruitment GETs on Tenant A return `200`; archived business excluded from contexts. | API preview/session/public responses; read-only SQL state. |
| **A3-2** | Worker/readiness introspection | Notification/AI worker owners and claim functions retain lifecycle filters/ACLs; queue state inspected read-only (no claim execution in Phase A). | Catalog function definitions/ACLs; queue counts. |
| **A4-1** | CI-03/MB-WP11 read-only | Module activations, module grants, effective permissions and impact-preview (GET) for disposable fixtures match accepted state; no new permission codes; withdrawn/inactive modules remain denied per eligibility policy. | API GET and effective-permission snapshots. |
| **A4-2** | MB-WP09 scoped reads | D Sams/Acme operator contexts and scoped GETs (`organisations/businesses`, recruitment openings/applications, workflow tasks, directory users, access grants) return only the selected business per operating context; no cross-business rows. | Scoped GET summaries; cross-business row-ID diff = 0. |
| **A5-1** | Security/RLS/tenant isolation | Unauthenticated protected GETs `401`; cross-tenant operator against host Tenant A `403 tenant_not_authorised`; Tenant A admin targeting Tenant B business `404`/`403` as non-disclosing; read-only catalog confirms FORCE RLS on protected tables. | Status/code matrix; RLS query results. |
| **A5-2** | Audit baseline | Historical profile/activity/business-lifecycle/tenant-lifecycle audit rows exist with expected actors/payload fields; no audit deletions; audit table hashes captured before controlled writes. | Audit summary queries + hashes. |
| **A6-1** | Cross-module scoping (read-only) | Disposable-tenant GETs for workforce departments/members/employments, workflow tasks, recruitment openings/applications, and signed public commerce catalogue/product/policies/site-content return `200` and respect operating-business scope; denied cross-business context returns `403`. | API GET matrix; cross-business leakage = 0. |
| **A7-1** | Protected-tenant parity snapshot | Dynamic snapshot of all 206 `tenant_id`-bearing public tables for D Sams/Acme captured and hashed. | Snapshot hash + row counts. |

**Phase A result:** PASS only if every check passes; otherwise stop and report.

---

## 5. Phase B — Controlled Write Verification (Requires Separate Approval)

**Do not execute until owner explicitly approves Phase B.** All writes occur only inside allowed disposable fixtures; restoration and cleanup are mandatory in `finally`/finally-equivalent recovery path.

| Check ID | Controlled action | Pass criteria | Cleanup / restoration |
|---|---|---|---|
| **B1** | Reversible profile edits on IMPL-018 (tenant legal name, legal entity fields, `Pilot Hosted` business contact/profile field, brand name) via `PATCH`; immutable `status` field rejected (`400`); business-scoped admin/ordinary/cross-tenant denials (`403`/`404`); profile-history/audit verified. | `200` updates with untouched fields preserved; expected `400/403/404`; audit `changed_fields`/`previous_values`/actor present. | Restore exact original values via supported `PATCH`; re-read and verify byte-equivalent profile fields; cleanup action logged. |
| **B2** | CI-03 cycle on `Pilot Hosted`: snapshot activations; register an inactive module, duplicate/idempotent checks, grant temporary permission, verify access, withdraw (P-1 immediate denial; new ineligible grant `400 permission_not_eligible`; existing grants preserved), idempotent repeat, reactivate, idempotent repeat. | All transition/denial/audit assertions match accepted CI-03 behavior; no silent grant deletion. | Revoke temporary grant (remains `revoked`); restore original module activation state (withdraw temporary module if it was originally inactive; leave originally active F&B unchanged); verify activations/grants match baseline except deliberate revoked temp grant/audit history. |
| **B3** | Tenant A controlled lifecycle/public chain: insert one temporary published recruitment opening + application test via signed storefront request; preview and suspend Tenant A business; verify all 11 public storefront/recruitment endpoints return `404 storefront_unavailable`, context excluded, suspended intake count 0; worker claim probes run inside transactions that always `ROLLBACK` and show no claims/preserved queue; reactivate business and verify public restored. Then suspend Tenant A tenant: verify session recovery states, tenant discovery scoping, ordinary routes `403 tenant_suspended`, public `404`, worker rollback probes no claims; verify Model B independent tenant remains authenticated/read-operational; reactivate Tenant A via authenticated recovery route and verify public restored. | Lifecycle/idempotency/audit/sibling/public/worker/isolation assertions all PASS; temporary opening/application created and cleaned; Model B unaffected throughout. | Always restore tenant/business to `active`; delete only temporary `bl04-prod-*` opening/application/notification rows and dependent temp rows via tightly scoped admin SQL under Tenant A; never delete audit events; verify `0` leftover `bl04-prod-*`. |
| **B4** | Sibling continuity & terminal fixture on IMPL-018: suspend `BL-01 Model A Verify Ops` (`307ba7bd`), verify `Pilot Hosted` remains active/accessible in contexts and API reads; reactivate suspended sibling. Attempt active transition on dedicated archived `04a8ca3c` (expected `409 business_archived_terminal`, no mutation). | Sibling unaffected and restored; archived fixture remains archived and terminal; audit unchanged except lifecycle transition rows for suspend/reactivate. | Reactivate sibling; never unarchive/delete `04a8ca3c`; verify original active/archived statuses restored. |
| **B5** | Security revocation on Tenant A: create temporary business-scope `access.manage_grants` grant for an existing disposable test account → preview allowed → revoke → immediate preview/transition `403 permission_denied`; invalid status/input negative checks. | Grant/revoke status codes and immediate denial; audit grant rows present; no unintended active grant. | Temporary grant stays `revoked`; no active temp grants remain; verify baseline active grants unchanged. |
| **B6** | Post-write audit & parity: query audit rows for B1–B5; verify actor/previous/next/changed-fields/reason and zero duplicate rows on idempotent repeats; re-snapshot D Sams/Acme across all 206 tenant-bearing tables and fixture baseline states. | Required audit rows present; D Sams/Acme `0/206` changed tables; fixture profile/status/activation states restored; cleanup log all `ok`. | If any mismatch: abort, do not claim pass, retain evidence and run documented restore checklist. |

**Out of scope for production writes (covered by local disposable BL-04 G1–G8 evidence):** creating new tenants (Model B provisioning), creating new legal entities/businesses, creating new workflow tasks/workforce records, creating permanent storefront orders/payments, provider calls. Production verifier re-validates their existing persisted outcomes and scoped read behavior in Phase A without adding irreversible records.

---

## 6. Audit Expectations, Cleanup, Rollback & Risks

### 6.1 Audit expectations
- Controlled writes must emit immutable `audit_events` with actor, object type/id, previous/next status or `changed_fields`/`previous_values`, and reason where supplied.
- Idempotent repeats must not create duplicate lifecycle/activity audit rows.
- Cleanup must **not delete audit events**; D Sams/Acme must generate zero audit rows during BL-04 verification.
- Final evidence includes audit counts/hashes before/after and the exact new rows attributable to the BL-04 run.

### 6.2 Cleanup requirements
- Every fixture mutation tracked in a cleanup ledger and executed unconditionally even on partial failure.
- Restore all temporarily suspended/reactivated businesses and tenants; preserve existing intentionally archived fixture `04a8ca3c` as the only terminal-archive disposable fixture.
- Remove temporary recruitment opening/application/notification rows and dependent temporary event/document rows by exact ID under disposable Tenant A only.
- Leave temporary grants explicitly `revoked`, temp modules restored to original activation state, `0` `bl04-prod-*` leftovers, and reconcile fixture + D Sams/Acme snapshots.

### 6.3 Rollback considerations
- **Application/migration rollback:** none planned because no deployment/migration is performed; production remains on `f1995e1`/`0098`/existing Render+Vercel deployments.
- **Controlled-write rollback:** supported API restore/reactivate/revoke plus tightly scoped temp-row deletion under disposable Tenant A/IMPL-018. If restore fails, stop immediately and submit evidence + manual recovery plan for owner approval; do not expand write scope.
- **Evidence preservation:** sanitized baseline/after snapshots, check log, cleanup ledger and audit diffs retained locally (`.local/`, gitignored) and summarized in a closure report after owner acceptance.

### 6.4 Risks & mitigations
| Risk | Mitigation |
|---|---|
| Accidental write to D Sams/Acme/other tenant | Hard-coded write allowlist; reject all other IDs; read-only SQL role/transactions; before/after 206-table parity gate. |
| Temporary public storefront/recruitment unavailability | Confined to disposable Tenant A; short maintenance window; explicit restore in `finally`; no live customer tenant touched. |
| Worker claim probe side effects | Only transactional probes ending in `ROLLBACK`; verify queue/attempt counts unchanged; no persistent notification/AI state. |
| CI-03/grant state drift | Snapshot original activations/grants; restore/revoke exactly; verify effective permissions and cleanup ledger. |
| Render cold-start/timeouts | Bounded timeouts + limited retries; record latency/fail status; no config changes. |
| Secret/PII leakage in evidence | Sanitized JSON/counts/IDs only; no tokens, passwords, connection strings or customer PII; local gitignored evidence. |
| Concurrent production data changes | Capture baseline and final snapshots; isolate fixture comparisons; distinguish legitimate live customer drift only where unavoidable, but any D Sams/Acme change during the run fails parity. |

---

## 7. Pass/Fail Acceptance Criteria & Evidence Retention

**Production acceptance PASS requires ALL of:**
1. Baseline identity confirmed: `f1995e1` Render/Vercel, hosted migrations through `0098`, no `0099`; GitHub `main` `57b9337` CI verified/closed.
2. All Phase A read-only checks PASS (`0` failures) with zero writes.
3. After separate Phase B approval, all controlled checks PASS (`0` failures), cleanup ledger all `ok`, and fixture reconciliation PASS.
4. D Sams/Acme snapshot parity: **`0` of 206 tenant-bearing tables changed**; no new D Sams/Acme audit rows; existing storefronts/orders/recruitment unchanged.
5. Audit evidence complete (actors/transitions/reason/changed fields; no duplicate lifecycle rows; no audit deletions).
6. No unresolved security/isolation failure, no leaked fixtures (`0` `bl04-prod-*`), and dedicated archived fixture remains archived.
7. Owner reviews results and accepts the consolidated BL-04 production acceptance/programme closure report.

**Not retained / not accepted:** any failure in allowlist guard, cleanup/restore, D Sams/Acme parity, cross-tenant isolation, or audit integrity; any residual active temp grant/module/business state; any unapproved deployment or migration.

**Evidence to retain (local, gitignored where sensitive):**
- Sanitized `bl-04-production-acceptance.json` with per-check ID, pass/fail, status/code, IDs/counts (no secrets/PII).
- Deployment/CI identity evidence (`f1995e1`, Render/Vercel deploy IDs, `57b9337` CI status).
- Read-only migration/catalog/ACL/FORCE RLS and audit summary outputs.
- Fixture + D Sams/Acme before/after snapshot hashes/counts and `0/206` parity proof.
- Cleanup/reconciliation ledger, temporary fixture IDs deleted, temp grant/module final states.
- PWA read-only smoke screenshot/evidence (optional local, sanitized).
- Final `BOMI-BL-04-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md` and register updates after owner acceptance; **committed locally only, no push/deploy under this plan**.

---

## 8. Approval Request

**Requested owner decision:** Approve execution of this BL-04 production acceptance plan:
1. **Phase A read-only verification** on existing production services/deployments and hosted database; and
2. **Phase B controlled non-destructive writes** limited to the existing disposable Tenant A / IMPL-018 fixtures, with mandatory restoration/cleanup.

**Explicitly not requested:** application deployment, database migration, credential/config change, new tenant provisioning, D Sams/Acme writes, provider/payment calls, or any push.
