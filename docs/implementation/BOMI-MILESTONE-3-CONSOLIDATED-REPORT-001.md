# Milestone 3 — Consolidated report (living)

**Updated:** 10 December 2026

**Recommendation:** ✅ **Milestone 3 programme complete** (owner-accepted 10 Dec 2026). Gate F / GATE-PROD remain separate.

| Layer | Status |
|-------|--------|
| Engineering | ✅ [BOMI-MILESTONE-3-ENGINEERING-COMPLETION-001.md](./BOMI-MILESTONE-3-ENGINEERING-COMPLETION-001.md) |
| Owner data | 📋 [BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md](./BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md) |
| Prerequisite | M2 D Sams tenant (partial) |

---

## Step summary

| Step | Engineering | Owner |
|------|-------------|-------|
| 3.01 | Platform evidence smoke ✅ | D Sams tenant smoke 📋 M3-O-01 |
| 3.02 | Ops note + backup posture ✅ | RPO/RTO/PITR 📋 M3-O-02/09/10 |
| 3.03 | SOP doc ✅ | Execute count 📋 M3-O-03 |
| 3.04 | Workflow list smoke ✅ | D Sams E2E 📋 M3-O-04 |
| 3.05 | SOP template ✅ | Content 📋 M3-O-05 |
| 3.06 | M2 WP5 link ✅ | Training 📋 M3-O-06 |
| 3.07 | Sign-off template ✅ | Signatures 📋 M3-O-07 |
| 3.08 | Declaration template ✅ | M1 + sign 📋 M3-O-08 |

---

## Engineering verification (hosted)

`pnpm m3:engineering-closeout` — **exit 0** (10 Dec 2026): `owner_dependencies`, `evidence_smoke`, `workflow_smoke` (operational workflow-catalogue path), `backup_posture` (`M3_BACKUP_PROBE=0`).

---

## Changelog

| Date | Update |
|------|--------|
| 2026-12-10 | M3 engineering package: smokes, backup posture, SOPs, registers, closeout |
| 2026-12-10 | Workflow smoke corrected to `GET /api/v1/operational/permissions/workflow-catalogue`; closeout fails if sub-checks fail |