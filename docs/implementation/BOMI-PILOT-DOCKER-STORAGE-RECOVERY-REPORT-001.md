# BOMI — Controlled Docker storage recovery report

**Executed:** 2026-12-18 (evening UTC+1)  
**Authorization:** Owner mandate — limited local Docker Tier A volume removal only  
**Hosted / SC-PAY / git push:** No changes, no deploy, no push

---

## 1. Executive summary

| Outcome | Result |
|---------|--------|
| **G1 `run-core-api-isolation.mjs`** | **PASS** — exit 0; Jest **11/11** (9 + 2 specs) |
| **Pilot HTTP `pnpm test:inv-ops-01-pilot-http`** | **PASS** — Jest **7/7** |
| **Batch 1 deletion** | **40** Tier A volumes removed (~**3.1 GB** volume footprint) |
| **Tier B protected volumes** | **Intact** (3/3) |
| **Hosted Render API** | **502** (separate blocker; read-only probe only) |

Docker ENOSPC that blocked Postgres `initdb` is **resolved for local verification** after batch 1. **221** unattached Tier A orphans remain (~15.6 GB reclaimable) if the owner later authorizes further batches for hygiene only.

---

## 2. Storage measurements

| Metric | Before batch 1 | After batch 1 |
|--------|----------------|---------------|
| Local volume count | 264 | **224** |
| Local volumes size (`docker system df`) | 18.8 GB | **15.68 GB** |
| Reclaimable (inactive) | 18.68 GB (99%) | 15.56 GB (99%) |
| Host `/System/Volumes/Data` | ~68% used (~70 GiB free) | unchanged |
| Containers | 3 stopped (unchanged) | 3 stopped |

**Removed:** 40 volumes × ~78 MB average ≈ **3.12 GB** Docker volume allocation.

**Not modified:** Images, containers, networks, build cache, `docker prune` commands.

---

## 3. Pre-deletion inspection (batch 1 protocol)

For each of the **40** candidates:

1. Listed in `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` as **Tier A** with container refs **`(none)`**.
2. Re-checked `docker ps -a --filter volume=<name>` → **empty** (no running/stopped container reference).
3. **Excluded** all three Tier B hashes by explicit deny-list in removal script.
4. Mounted read-only (`alpine`) and confirmed **`PG_VERSION=16`** and standard Postgres 16 datadir layout (`base`, `pg_wal`, etc.) — consistent with disposable `postgres:16-alpine` integration probes, not named project evidence stores.
5. **Creation dates:** 2026-12-17/18 (see JSON log per volume).

**Classification:** Ephemeral local test Postgres data; **recreatable** by existing `scripts/database/*` disposable containers.

---

## 4. Exact removal record (batch 1)

**Count:** 40  
**Commands:** Individual `docker volume rm <64-char-name>` only (no wildcards, no prune).

**Full audit JSON:** `BOMI-PILOT-DOCKER-VOLUME-BATCH1-REMOVAL-LOG.json`  
**Runner (batch 1 only):** `scripts/database/docker-volume-batch1-remove.mjs` (stops on first unexpected ref or non-PG16 content).

**First five removed (name = ID):**

| # | Volume name / ID |
|---|------------------|
| 1 | `9c0a1efa4fb99932a0d36eef195637bb677c3a51b37d6e97894aebea1e0deb36` |
| 2 | `d76c8260d7f4ff7c61d92dfced0759a5ddf8994ff302d8e78f8f85c2e8218a66` |
| 3 | `44ece56dc838aee43aa7eae0851239365faa3e981c8fb8c6f3c1e8c2cf7ef86c` |
| 4 | `f89a68deaf176a3af70a9a7d2ab8dc58ae5b7dd4d5fca1fd9be4791edfe5d022` |
| 5 | `77254a826f5dba5ff65249d4ce51a4a1493e2db482e6c6dd57cddaf5758679ea` |

… **35 additional** entries in the JSON log (through `4ae079040d0726cce19cccb6c742696fc43f5789627e6d0eb8beeef32e1f5cd2`).

---

## 5. Protected Tier B — post-check

| Volume ID | Container | Status |
|-----------|-----------|--------|
| `ca42de97e262afa82613ff473e29d36744e2f5f8c28b8394935b885d8d5f12f9` | `bomi-commerce-schema` | **Present** — not deleted |
| `d6e9bf3b7d87b265a42a3a936c92579d54168a51dd0008a17847a4e36b50323f` | `bomi-sc-pay-r1-ownership` | **Present** — not deleted |
| `f95aabbd891aa937eadda6ff0b41ff9b80925e644f239ec219f34299626c1c93` | `bomi-inv-ops-probe` | **Present** — not deleted |

---

## 6. Verification suite results (post-cleanup)

| Command | Exit | Result | Notes |
|---------|------|--------|-------|
| `node scripts/database/run-core-api-isolation.mjs` | **0** | **PASS** | `core-api-http-database.spec.ts` **9** tests + `business-control-food-http-database.spec.ts` **2** tests = **11/11** |
| `pnpm test:inv-ops-01-pilot-http` | **0** | **PASS** | `inv-ops-01-pilot-http-database.spec.ts` **7/7** |
| `pnpm test` | **0** | **PASS** | 102 suites, **444** passed |
| `pnpm typecheck` | **0** | **PASS** | |
| `pnpm --filter @bomi/server... build` | **0** | **PASS** | |
| `pnpm --filter @bomi/web build` | **0** | **PASS** | |

Console output archived locally: `/tmp/g1-isolation.log`, `/tmp/pilot-http.log`, `/tmp/pnpm-test.log` (integrator machine).

**Failure class:** None for application or local DB harness — prior failures were **environment (Docker ENOSPC)**.

---

## 7. Hosted environment (read-only)

| Probe | Result |
|-------|--------|
| `GET https://bomi-gtxf.onrender.com/health` | **502** |

No restart, redeploy, env change, or hosted data mutation. **Authenticated browser UAT** remains blocked until API healthy (`DEF-PILOT-HOSTED-API-UNAVAILABLE`).

---

## 8. Optional batch 2 (not executed)

G1 and pilot HTTP are **green** after batch 1. **No further deletion** was performed per mandate (“do not automatically delete more” once sufficient).

If the owner wants **disk hygiene only** (not required for G1):

- **221** remaining Tier A orphans (~15.56 GB reclaimable per `docker system df`).
- **Next candidates:** next 40–80 rows in `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` with same inspection protocol.
- **Still excluded:** all Tier B volumes and any volume with container references.

---

## 9. Recommended next actions

1. **Owner:** Review batch 1 JSON log; approve or reject optional batch 2 for hygiene.  
2. **Ops:** Restore Render API (**502**) — then re-run `hosted-pilot-readonly-uat.mjs` and `run-hosted-pilot-readonly-browser.mjs`.  
3. **Programme:** Update acceptance gate — **G1 PASS** locally; hosted UAT and full pilot freeze still pending API + browser evidence review.  
4. **Git:** Commit recovery artefacts when owner approves (no push without separate approval).

**End of report.**