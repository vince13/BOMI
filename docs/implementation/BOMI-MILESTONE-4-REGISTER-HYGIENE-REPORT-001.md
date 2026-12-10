# BOMI — Milestone 4 register hygiene (completion report)

**Date:** 10 December 2026  
**Tracker:** `BOMI-MVP-LAUNCH-TRACKER-001.md` §M4

## 4.01 — Deferred register P10-C4 tranche 1 truth

**Status:** ✅ **COMPLETE**

Reconciled `docs/implementation/deferred-scope-register.md`:

- `P10-C4` row updated from blanket **Deferred** to **Partially completed (tranche 1)** with explicit in-scope vs remaining scope.
- Addendum records tranche 1 artefacts and notes hosted `0017` may still be pending per `BOMI-PROGRAMME-PRODUCTION-DEPLOYMENT-GATE-001.md`.

**Authority:** `BOMI-P10-C4-SCOPE.md`, `BOMI-P10-C4-COMMERCIAL-TRANCHE-1-COMPLETION-REPORT-001.md`.

## 4.02 — R9 run or accepted residual

**Status:** ✅ **ACCEPTED RESIDUAL RECORDED** (R9 remains **OPEN** — not closed)

| Lane | Tool | Outcome |
|------|------|---------|
| Disposable PG 16.16 | `pnpm test:r9-disposable` (`r9-wp01-disposable-matrix.mjs`) | Run on demand (`M4_RUN_R9_DISPOSABLE=1` in closeout); criteria 1–4, 8 |
| Hosted Supabase | `pnpm m4:r9-hosted-posture` | **PASS** (10 Dec 2026): TEMP revoked; helpers EXECUTE/`search_path`; `construction_boq_versions` present; pooler TEMP + direct-helper blocked; C7 partial |
| Full closure | — | **Not claimed** — IMPL-014 §6 criteria 5–7 adversarial pooler matrix + `hospitality_reference` WP01 exception |

**Rule:** Do not describe R9 as closed in acceptance records until both disposable **and** full Supabase pooler adversarial verification pass per `BOMI-IMPL-014-SCOPE.md` §6.

**Still open unchanged:** RES-1–8, `authority_limits.enforcement = not_enforced`.

## Commands

```bash
pnpm m4:r9-hosted-posture
M4_RUN_R9_DISPOSABLE=1 pnpm m4:register-hygiene-closeout
```

## Next programme focus (owner)

- **Product UX:** premium everyday-user look and feel (separate workstream — not Milestone 4).
- **Optional deploy:** hosted `0017` + construction commercial grants when gate authorised.
- **R9:** schedule full pooler adversarial matrix when owner prioritises platform security closure.