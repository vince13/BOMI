# Milestone 2 — Consolidated report (living)

**Updated:** 10 December 2026  
**Customer:** D Sams Oven & Table  
**Recommendation:** **NO-GO** for Milestone 2 **programme complete** until owner dependencies cleared. **GO** — engineering package complete; execute WP3 when register is green.

**Engineering:** [BOMI-MILESTONE-2-ENGINEERING-COMPLETION-001.md](./BOMI-MILESTONE-2-ENGINEERING-COMPLETION-001.md)  
**Deferred owner data:** [BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md](./BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md)

---

## Local verification status (owner workstation)

Commands and **expected** results until Gate B + `d-sams-production.local.json` exist:

| Command | Exit | Meaning |
|---------|------|---------|
| `pnpm m2:orchestrator-dry-run` | **0** | Engineering gap report only (`gate_b_preflight_gaps`, `ok_for_execute: false`). Readiness should be **ok** when `.env.local` has `DATABASE_ADMIN_URL` + API reachable. |
| `pnpm m2:gate-b-preflight` | **1** | **Expected** while `docs/pilot/d-sams-production.local.json` is missing and/or `GATE_B_VALIDATED≠1`. Not a platform failure. |

**Current gaps (typical):**

- `config_file_exists` → **false** — copy `docs/pilot/d-sams-production-configuration.template.json` → `d-sams-production.local.json` after tenant activation.
- `engineering_readiness_script` → must be **true** before WP3 execute; if **false**, re-run `node scripts/pilot/d-sams-readiness-check.mjs` (API health or missing `.env.local` vars).

**Strict preflight passes only when:** production local JSON present, non-assurance UUIDs, populated master-data arrays, `GATE_B_VALIDATED=1`, and readiness script exit 0.

### Disposable hosted verification (engineering — not programme complete)

**Executed 10 Dec 2026** — `HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1` + `--playwright --teardown` ([runbook](./BOMI-MILESTONE-2-DISPOSABLE-VERIFICATION-RUNBOOK-001.md)):

| Phase | Result |
|-------|--------|
| Bootstrap → activate → sync | ✅ disposable tenant `187600ef-…` |
| Master data apply | ✅ `d_sams_apply_ok`, failed 0 |
| Configuration verify | ✅ all `pilotMatch` true |
| Tenant isolation | ✅ 4/4 |
| WP4 bundle | ✅ 3 PASS, 4 owner DEFERRED |
| Playwright `test:e2e:m2-hosted` | ✅ **3/3** (~54s) |
| Teardown | ✅ 107 rows + tenant row deleted |

Does **not** satisfy Gate B, O-04/O-07/O-08/O-12, or **M1** decisive test.

---

## Completed work

| Work package | Deliverable | Status |
|--------------|-------------|--------|
| WP1 | Configuration readiness report | ✅ |
| WP1 | Gate A/B/C/F reconciliation | ✅ (B/C/F open documented) |
| WP1 | Assurance config verify (read-only) | ✅ 100% pilot keys on assurance scope |
| WP1 | Engineering readiness check | ✅ `d_sams_readiness_ok` |
| WP2 | Tenant provisioning runbook | ✅ (not executed) |
| WP2 | Production config template | ✅ |
| WP2 | Gate B preflight + WP3 orchestrator (dry-run) | ✅ |
| WP4 | Verification plan | ✅ |
| WP5 | Pilot readiness pack (walkthrough, training, parallel) | ✅ |
| WP1 | Owner intake checklist | ✅ |
| M1 dependency | Launch spine owner-accepted | ✅ |
| WP2 | Tenant bootstrap + activation + sync + full orchestrator | ✅ |
| WP3 | Execute path (gated); no tenant created | ✅ tooling / 📋 deferred |
| WP4 | `pnpm m2:wp4-verify` (DEFERRED owner cases logged) | ✅ |
| Owner register | O-01–O-14 documented | ✅ |
| Closeout | `pnpm m2:engineering-closeout` | ✅ |

---

## Owner dependencies (blocking WP3+)

| Dependency | Gate | Owner action |
|------------|------|----------------|
| Gate B workbook complete | B | Submit real org, staff, catalogue, opening count plan |
| Opening stock / finance | B + 2.07 | Count + balances sign-off before apply |
| Real staff identities | B | Emails for invite flow |
| Gate F go-live | F | After WP4 — separate authorisation |
| Gate C / R9 | C | Programme residuals — not closed by M2 alone |

---

## Provisioning evidence (D Sams production)

| Item | Value |
|------|--------|
| D Sams `tenantId` | *Not created* |
| D Sams `businessId` | *Not created* |
| Onboarding session | *N/A* |

**Reference tenants (do not reuse):**

- Assurance: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` / business `…aaab`  
- IMPL-018 pilot: `a0190180-0000-4000-8000-000000000001` / business `25aec17c-314a-4fbc-af08-ac812461a21b`

---

## Configuration verification

| Scope | Result |
|-------|--------|
| Assurance + local JSON | All template keys found (10 Dec 2026) |
| D Sams production | **Not run** — no tenant |

---

## Staff and access verification

**Not started** — requires Gate B staff list and D Sams tenant.

---

## Tenant isolation

| Test | Result |
|------|--------|
| Pilot vs assurance | ✅ (M1 hosted evidence) |
| D Sams vs assurance | **Pending** WP4 |

---

## Operational walkthrough (WP5)

**Draft pack ready** — execute on D Sams tenant after WP3: `BOMI-MILESTONE-2-WP5-PILOT-READINESS-PACK-001.md`.

---

## Outstanding governance gates

| Gate | Status |
|------|--------|
| Gate A | ✅ Passed |
| Gate B | ❌ Open |
| Gate C | ❌ Open |
| Gate F / GATE-DSAMS | ❌ Open |
| R9, RES, authority_limits | ❌ Open |

---

## GO / NO-GO

| Decision | Rationale |
|----------|-----------|
| **NO-GO** — Milestone 2 **complete** | O-01–O-12 pending; M1 decisive test not run |
| **GO** — engineering handoff | `milestone_2_engineering_closeout` exit 0 |
| **GO** — WP3 `--execute`** | When `pnpm m2:owner-dependencies` shows `ready_for_wp3_execute: true` |

---

## Changelog

| Date | Update |
|------|--------|
| 2026-12-10 | M1 accepted; WP1 report + WP2 runbook; consolidated report opened; M2 directive issued |
| 2026-12-10 | WP4 plan, WP5 pack, Gate B intake checklist, hosted M2 scripts (`gate-b-preflight`, orchestrator dry-run, isolation) |
| 2026-12-10 | Consolidated report § local verification — documents expected `m2:orchestrator-dry-run` (0) vs `m2:gate-b-preflight` (1) until production local JSON + Gate B validated |
| 2026-12-10 | M2 engineering completion: bootstrap/activation orchestration, owner deps register, WP4 verify, closeout — **no D Sams tenant created** |