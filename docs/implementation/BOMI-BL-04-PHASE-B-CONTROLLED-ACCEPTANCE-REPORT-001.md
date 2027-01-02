# BOMI — BL-04 Phase B Controlled Production Verification Report

**Document ID:** `BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001`  
**Date (UTC):** 2027-01-02  
**Plan:** `BOMI-BL-04-PRODUCTION-ACCEPTANCE-PLAN-001.md`  
**Status:** **PHASE B COMPLETE — ALL AUTHORISED OPERATIONS PASS (51/51 checks; 11/11 cleanup actions OK).**  
**Scope:** Existing disposable Tenant A (`aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`) and IMPL-018 (`a0190180-0000-4000-8000-000000000001`) only; Model B read-only; D Sams/Acme read-only.

---

## 1. Execution Summary

- **Authorised operations:** reversible profile edits/exact restore, CI-03 activity cycle, business/tenant suspend & authenticated recovery, sibling continuity, public storefront/recruitment checks, worker claim/gating checks, temporary grant revocation/restoration, audit/idempotency checks, mandatory cleanup and parity verification.
- **Runtime checks:** 41/41 PASS; **post-cleanup read-only verification:** 10/10 PASS; **total 51/51 PASS**.
- **Cleanup ledger:** 11/11 OK. No temporary `bl04-prod-*` fixtures remain. No audit records were deleted. No migrations, schema changes, permission-definition changes, environment/credential-config changes, deployments, or pushes occurred.
- **Release identity before/after:** Render `/health/grant-routing` returned `buildCommit = f1995e1f2f7e16136cca4345c11cc6c516e6db72`; existing `f1995e1` deployment/database `0098` unchanged.
- **Before/after fixture parity:** Runtime `CLEANUP.1` compared the full pre-write functional fixture baseline to post-cleanup state; **`mismatchKeys: []`**. Read-only verification confirmed profiles, statuses, activations, grants, recruitment/notifications, storefront credential metadata, nonces, commerce counts and AI queue restored to accepted baseline.
- **D Sams/Acme parity at BL-04 completion:** Preflight and immediate post-cleanup protected-tenant snapshots both had **206 tables** and digest **`483afdad6d80b2f67266ab78bf3cf663`**; **0 of 206 tables changed** by BL-04.
- **Post-completion external observation:** After BL-04 finished, concurrent external D Sams storefront requests (D Sams credential `3b8f8b1e...`, prefix `sf_c27bf29d309daea4` — not used by BL-04) occurred at `03:19:34–03:19:38Z` and changed D Sams auth/credential metadata. Current D Sams digest is `d7c7675c1e9ee91f4627a74e7f685ab3`; BL-04 made **zero** D Sams/Acme writes. See §6.

---

## 2. Individual Operation Results (Runtime Checks — 41/41 PASS)

| Check ID | Result | Key Evidence |
|---|---|---|
| `PB-00 release identity before writes` | **PASS** | `/health/grant-routing` `200`, `buildCommit = f1995e1...` |
| `PB-00 fixture preflight and baselines` | **PASS** | Tenant A/IMPL-018/Model B active; archived fixture `04a8ca3c` archived; Tenant A storefront active/published; credential active; 3 queued AI runs; 206 D Sams/Acme tables digest `483afdad...`; audit before: Tenant A 705, IMPL-018 192, Model B 3, D Sams 3892 |
| `B1.1 tenant profile update and immutable rejection` | **PASS** | Tenant legal name/TZ/label updated `200`, status active; status mutation rejected `400` |
| `B1.2 legal entity profile update and immutable rejection` | **PASS** | LE name/reg/jurisdiction updated `200`; status mutation rejected `400` |
| `B1.3 business profile update and immutable rejection` | **PASS** | `Pilot Hosted` name/summary/contact updated `200`; status mutation rejected `400` |
| `B1.4 brand profile update` | **PASS** | Brand name updated `200` |
| `B1.5 cross-tenant profile edit denied` | **PASS** | Tenant B token against IMPL-018 denied `403 tenant_not_authorised` |
| `B1.6 profile audit and profile-history` | **PASS** | Audit rows matched for tenant/LE/business/brand with actor `a0190180...0002` and changed fields; profile-history `200` |
| `B1.7 profile exact restoration` | **PASS** | All four profile resources restored via `PATCH` `200` to exact original values |
| `B2.1 hospitality register/reactivate and idempotent repeat` | **PASS** | `withdrawn → active` `200`; duplicate register `201 alreadyApplied:true`; audit count delta on repeat `0` |
| `B2.2 temporary hospitality grant active/effective` | **PASS** | Grant `201`, active, ID `6fef79e7...`; operator effective permissions included `hospitality.manage_rooms` |
| `B2.3 CI-03 impact preview` | **PASS** | `200`; active modules included hospitality, proposed excluded; ineligible industry grants count `1` |
| `B2.4 activity withdraw, idempotent repeat and duplicate conflict` | **PASS** | `active → withdrawn` `200`; repeat `alreadyApplied:true`; audit delta `0`; duplicate POST `409 module_activation_withdrawn_exists` |
| `B2.5 P-1 preserved grant, eligibility denial and new-grant denial` | **PASS** | Grant row remained `active`; effective permissions omitted hospitality; new grant and role template rejected `400 permission_not_eligible` |
| `B2.4b CI-03 withdraw audit actor/previous-state` | **PASS** | History event matched actor `a0190180...0002`, status `withdrawn`, previous `active` |
| `B2.6 reactivation, idempotent repeat and restored eligibility` | **PASS** | `withdrawn → active` `200`; repeat `alreadyApplied:true`; audit delta `0`; effective permission restored |
| `B2.7 restore original hospitality withdrawn state` | **PASS** | Restored `200` to original `withdrawn` |
| `B2.8 temporary hospitality grant revoked, audited and removed` | **PASS** | Revoke `200` + idempotent repeat; 2 audit rows retained; temporary grant row removed, grant table restored |
| `B3.0 active public storefront and recruitment baseline` | **PASS** | `200` for notice/status, catalogue, active product `staging-smoke-mxnoterg`, policies, site-content, openings, temp opening `bl04-prod-20270102031001` |
| `B3.1 active worker claims (transaction rollback only)` | **PASS** | Notification claim included temp notification; AI claim returned `1` row scoped to Tenant A business; all probes rolled back |
| `B3.2 business suspend, non-destructive state and idempotent repeat` | **PASS** | `active → suspended` `200`; tenant active/storefront published/opening published/grants unchanged (3 active); audit actor/previous/status correct; repeat `alreadyApplied:true`, audit delta `0` |
| `B3.3 business suspended public surfaces unavailable and no intake recorded` | **PASS** | All 11 storefront/recruitment endpoints `404 storefront_unavailable`; blocked application count `0` |
| `B3.4 business suspended worker gating and queue preservation` | **PASS** | Notification/AI claims `0`; temp notification preserved `queued`, `attempt_count: 0` |
| `B3.5 business suspended excluded from operating contexts` | **PASS** | Tenant A operating contexts empty while business suspended |
| `B3.6 business reactivation restores public surfaces and workers` | **PASS** | `suspended → active` `200`; catalogue/opening `200`; notification and AI claims resumed |
| `B3.7 restored recruitment intake succeeds` | **PASS** | Signed application `201`, reference `APP-FF93BEEDD58B`, temp application `fc150843...` |
| `B3.8 tenant suspend, preview, non-destructive state, audit and idempotent repeat` | **PASS** | Preview warnings/counts checked; `active → suspended` `200`; business active/storefront published/opening published; audit actor/prev/status correct; repeat `alreadyApplied:true`, audit delta `0` |
| `B3.9 tenant suspended session, discovery, allow-list, ordinary blocking and non-root denial` | **PASS** | Admin session `suspended` + `canRecover:true`; ordinary/business admin `canRecover:false`; tenant discovery restricted; contexts empty; ordinary/admin APIs `403 tenant_suspended`; profile read allow-list works; recovery preview `200`; non-root reactivation `403` |
| `B3.12 Model B read-only operational during Tenant A suspension` | **PASS** | Model B session `200 active`; tenant read `200 active`; Model B listed; zero writes to Model B |
| `B3.10 tenant suspended public surfaces unavailable and no intake recorded` | **PASS** | All 11 endpoints `404 storefront_unavailable`; blocked application count `0` |
| `B3.11 tenant suspended worker gating` | **PASS** | Notification/AI claims `0` |
| `B3.14 tenant recovery, idempotent repeat, audit and public/worker restoration` | **PASS** | `suspended → active` `200`; repeat `alreadyApplied:true` audit delta `0`; session/operating business restored; contexts include Tenant A business; catalogue/opening `200`; workers resumed; recovery audit actor/prev/status correct |
| `B4.1 sibling suspend, idempotent repeat, audit and preserved siblings` | **PASS** | `307ba7bd` suspended `200`; `Pilot Hosted` active; archived `04a8ca3c` archived; audit actor/prev/status correct; repeat `alreadyApplied:true`, audit delta `0` |
| `B4.2 sibling continuity while sibling suspended` | **PASS** | Owner/operator contexts retained `Pilot Hosted` and excluded suspended sibling; suspended sibling session `403 operating_business_not_authorised`; Pilot Hosted session/scoped read `200` |
| `B4.3 sibling reactivation and restored contexts` | **PASS** | `307ba7bd` reactivated `200`; repeat idempotent, audit delta `0`; contexts restored to both active businesses; archived remains archived |
| `B4.4 existing archived fixture remains terminal and unaltered` | **PASS** | `04a8ca3c` preview `transitionAllowed:false`; active/suspended attempts `409 business_archived_terminal`; audit delta `0`; remains `archived` |
| `B5.1 temporary access grant created and authority active` | **PASS** | Preview before `403`; temp grant `201` active `337096e0...`; preview with grant `200` |
| `B5.2 temporary grant revocation immediate denial and audit` | **PASS** | Revoke `200`, row `revoked`; preview immediately `403 permission_denied`; 2 audit rows |
| `B5.3 temporary grant removed; grant baseline restored with audit retained` | **PASS** | Temp grant deleted; 2 audit rows retained; Tenant A grant table exact baseline (3 active / 2 pre-existing revoked, 5 total); preview restored `403` |
| `CLEANUP.1 fixture functional parity restored` | **PASS** | All baseline fixture keys restored; `mismatchKeys: []` |
| `CLEANUP.2 no temporary bl04-prod fixtures remain` | **PASS** | Leftover opening/application/notification/hospitality grant/access grant all `0` |

---

## 3. Post-Cleanup Read-Only Verification (10/10 PASS)

| Check ID | Result | Key Evidence |
|---|---|---|
| `FINAL.0 release identity unchanged` | **PASS** | `/health/grant-routing` `200`, `buildCommit = f1995e1...` |
| `FINAL.1 fixture profiles and lifecycle statuses restored` | **PASS** | Profiles/names/contact/status exact baseline; Tenant A/IMPL-018 active; `307ba7bd` active with original profile; `04a8ca3c` archived; Model B active |
| `FINAL.2 grant tables restored` | **PASS** | Tenant A 3 active/2 pre-existing revoked/5 total; IMPL-018 3 pre-existing revoked hospitality grants; temp IDs absent |
| `FINAL.3 activation state restored` | **PASS** | Tenant A 3 active activations; IMPL-018 `Pilot Hosted` F&B active/hospitality withdrawn; sibling construction withdrawn; archived F&B active |
| `FINAL.4 temporary fixtures removed; BL-04 storefront/credential/nonce/commerce/worker state restored` | **PASS** | Tenant A recruitment openings/applications/events `0`; notifications `8`; storefront active/published; credential `last_used_at 2027-01-02T01:31:44.334Z`, `updated_at 2026-12-15T13:58:29.663Z`; nonces `55` digest `61e7f769...`; BL-04 credential-specific rate buckets `7/7`; commerce `2 quotes / 8 orders / 0 payment intents`; AI queued `3` |
| `FINAL.5 no bl04-prod temporary fixtures remain` | **PASS** | All five temp counts `0`; temp slug absent |
| `FINAL.6 audit integrity retained` | **PASS** | Audit counts before→after: Tenant A `705→715` (+10), IMPL-018 `192→210` (+18), Model B `3→3` (0), D Sams `3,892→3,892` (0); no deletion; 2 audit rows retained for each removed temp grant; Tenant A storefront auth events `1518→1530` (+12, retained) |
| `FINAL.7 D Sams/Acme parity at BL-04 completion` | **PASS** | 206 tables; preflight digest `483afdad...` = immediate post-cleanup digest `483afdad...`; **0 changed tables** |
| `FINAL.8 cleanup ledger complete` | **PASS** | 11 cleanup actions, 0 failed |
| `FINAL.9 post-completion external D Sams activity observation` | **PASS (observation recorded)** | External D Sams storefront credential `3b8f...` requests after completion (`03:19:34–03:19:38Z`): 8 new D Sams auth events, D Sams credential `last_used_at 03:19:37.781Z`, shared `::1` rate rows `762→764`; BL-04 credential-specific buckets unchanged; not caused by BL-04 |

---

## 4. Before/After Fixture Snapshot Summary

- **Pre-write runtime baseline** captured before any write; **post-cleanup runtime parity** checked every functional key and passed with `mismatchKeys: []`.
- **Final read-only snapshot** (`.local/bl-04-phase-b-controlled.json` → `fixtureAfterSnapshot`): all tenants/businesses/legal entities/brands/activations/grants/recruitment/notifications/storefront/credential/nonces/commerce/AI queue match accepted baseline.
- Runtime cleanup restored any credential metadata/nonces/touched rate buckets and deleted all temporary rows; no `bl04-prod-*` remains.

---

## 5. Cleanup Ledger (11/11 OK)

1. `restore_profile_tenant` — 200
2. `restore_profile_legalEntity` — 200
3. `restore_profile_business` — 200
4. `restore_profile_brand` — 200
5. `revoke_temporary_hospitality_grant_main` — 200 (revoked + idempotent repeat; audit retained)
6. `delete_temporary_hospitality_grant` — 1 row deleted (audit retained)
7. `delete_temporary_access_grant` — 1 row deleted (audit retained)
8. `delete_temporary_recruitment_and_notification_fixtures` — 1 application + 1 application event + 1 opening + 1 notification deleted
9. `cleanup_storefront_nonces` — 34/34 request nonces deleted
10. `restore_storefront_credential_metadata` — 1 row restored
11. `restore_storefront_rate_limit_counters` — 774 rows removed / 762 baseline rows restored

---

## 6. Outstanding Defects, Blockers & External Activity Note

- **BL-04 product defects:** **None.**
- **BL-04 blockers:** **None.** All authorised operations and cleanup passed; fixture baseline restored; no temp fixtures remain; audit records retained; no D Sams/Acme writes by BL-04.
- **External production activity observation (not caused by BL-04):** The live D Sams storefront is receiving concurrent requests using D Sams' own credential (`3b8f8b1e...`, prefix `sf_c27bf29d309daea4`). Requests occurred before Phase B (`02:22–03:08Z`) and after BL-04 completion at `03:19:34–03:19:38Z`. Those requests add D Sams storefront auth events and update D Sams credential `last_used_at` (and shared `::1` rate-limit counters), so the current live D Sams digest is `d7c7675c1e9ee91f4627a74e7f685ab3` while the immediate post-Phase-B parity digest was `483afdad6d80b2f67266ab78bf3cf663` (identical to preflight, 0/206 changed). BL-04 did not write to D Sams/Acme and cannot restore external traffic without violating the read-only boundary; no corrective action was taken.
- **Execution note:** The initial Phase B runner completed all operations and cleanup, then failed during local evidence assembly due to a local block-scoped variable reference (`authEventsBefore`). No production state was affected; final evidence was assembled through a separate read-only pass. This was a local verifier defect, not a BOMI product defect.

**Stop point:** Phase B report submitted for owner acceptance. No deployment, migration, push, or further production change is authorised or performed.
