# Milestone 3 — Backup & PITR ops note (hosted)

**Step:** 3.02  
**Date:** 10 December 2026  
**Tier:** Supabase **Free** (current hosted project) — **no PITR**

---

## What engineering verified

| Control | Status |
|---------|--------|
| Manual `pg_dump` via `npm run db:hosted-free-backup` | **Available** (used for IMPL-018 pre/post migrations) |
| Dump storage | `.local/backups/` (gitignored) — **owner must copy off-repo** |
| Automated posture probe | `pnpm m3:backup-posture` (`M3_BACKUP_PROBE=0` skips live dump in closeout) |
| Disposable rehearsal | `scripts/ops/disposable-backup-rehearsal.mjs` (local Docker) |

---

## Owner deferred (not invented)

| ID | Decision |
|----|----------|
| **M3-O-02** | Production **RPO** and **RTO** (ADR-013) |
| **M3-O-09** | Whether to upgrade tier / purchase **PITR** before live client data |
| **M3-O-10** | Paired **Postgres + R2** restore drill on staging |

---

## References

- `docs/operations/backup-and-recovery.md`
- `docs/operations/BOMI-BACKUP-RECOVERY-REHEARSAL-001.md`
- IMPL-018 hosted evidence: pre/post `bomi-staging-pre-impl-018-*.dump`