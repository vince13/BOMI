# BOMI — Backup & Recovery Rehearsal 001

**Date:** 8 December 2026.  
**References:** ADR-013, `docs/operations/backup-and-recovery.md`.

---

## 1. Scope of this document

Defines **disposable local** rehearsal and **staging** steps the owner executes. Agents do not run hosted Supabase PITR or production restores.

## 2. Local disposable drill

**Script:** `scripts/ops/disposable-backup-rehearsal.mjs`

**Prerequisites:** Docker container `bomi-pg` (or set `BOMI_PG_CONTAINER`).

**Steps:**

1. `pg_dump` inside container.
2. Copy dump to host temp directory.
3. `CREATE DATABASE … TEMPLATE …` for clone verification.

**Pass criteria:** Dump file non-empty; restore database created without error.

## 3. Staging paired drill (owner)

| Step | Action |
| ---- | ------ |
| 1 | Record timestamp T0 and evidence object IDs + R2 keys for synthetic tenant |
| 2 | Trigger Supabase backup snapshot (provider UI) |
| 3 | Export R2 object list for tenant prefix |
| 4 | Restore DB to new staging branch per provider runbook |
| 5 | Reconcile: row counts for evidence metadata; spot-check R2 GET via presign |
| 6 | Document actual RPO (T0 − backup time) and RTO (restore duration) |

## 4. Failure modes

- Restored DB without R2 bytes → evidence reads must fail closed, not 404 public URLs.
- R2 bytes without metadata → orphaned object report; no auto-link without audit.

---

**RPO/RTO targets and PITR purchase remain owner decisions in ADR-013.**