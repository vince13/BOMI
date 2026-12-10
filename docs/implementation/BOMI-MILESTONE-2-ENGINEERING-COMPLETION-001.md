# Milestone 2 — Engineering completion (owner data deferred)

**Date:** 10 December 2026  
**Milestone 2 programme status:** 🟡 **PARTIAL** — engineering **complete**; owner Gate B + provisioning data **deferred**  
**Decisive test M1:** ❌ **NOT STARTED** (requires D Sams tenant — blocked on owner data)

---

## What engineering delivered

| WP | Deliverable | Status |
|----|-------------|--------|
| WP1 | Readiness report, intake checklist, owner decision cross-ref | ✅ |
| WP2 | Runbook, tenant bootstrap, activation, sync-config, orchestrator | ✅ |
| WP3 | Gated execute path (`--execute`); **no production tenant created** | ✅ tooling / 📋 data deferred |
| WP4 | Verification plan + `hosted-d-sams-wp4-verify.mjs` (DEFERRED sections logged) | ✅ |
| WP5 | Pilot readiness pack (walkthrough, training, parallel run template) | ✅ |

**Owner register:** [BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md](./BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md)

---

## Commands

```bash
pnpm m2:owner-dependencies      # deferred O-* items
pnpm m2:orchestrator-dry-run    # gap report (exit 0)
pnpm m2:gate-b-preflight        # strict (exit 1 until Gate B + JSON)
pnpm m2:wp4-verify              # engineering checks + DEFERRED owner tests
pnpm m2:engineering-closeout    # summary JSON
```

**Disposable hosted verification (no Gate B data):** [runbook](./BOMI-MILESTONE-2-DISPOSABLE-VERIFICATION-RUNBOOK-001.md) — `HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1 pnpm m2:disposable-verify [--playwright]`

**WP3 execute (owner only, when register clear):**

```bash
GATE_B_VALIDATED=1 HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1 \
HOSTED_DSAMS_LEGAL_NAME='<from Gate B>' \
HOSTED_DSAMS_PRIMARY_LOCATION_NAME='<from Gate B>' \
node scripts/hosted/hosted-d-sams-provision-orchestrator.mjs --execute
```

---

## Tracker steps — engineering vs owner

| Step | Engineering | Owner |
|------|-------------|-------|
| 2.01 | Tooling + register | Gate B workbook |
| 2.02–2.03 | Bootstrap + activation scripts | Legal name, location, approvals |
| 2.04–2.05 | Apply + verify scripts | Production JSON from Gate B |
| 2.06 | Invite/grant surfaces (M1) | Staff roster |
| 2.07 | — | Opening stock/finance |
| 2.08 | Isolation script | D Sams IDs from WP3 |
| 2.09 | Walkthrough template | Execution + sign-off |
| 2.10 | Policy documented | Dispatch amendment if needed |

---

## GO / NO-GO

| | |
|-|-|
| **Engineering GO** | Proceed to owner Gate B collection |
| **Milestone 2 complete** | **NO-GO** until O-01–O-12 satisfied and WP3 execute + WP4 pass + WP5 walkthrough |

**Living report:** [BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md](./BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md)