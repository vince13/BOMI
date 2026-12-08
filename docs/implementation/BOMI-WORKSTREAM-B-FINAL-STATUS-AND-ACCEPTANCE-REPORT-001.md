# BOMI — Workstream B final status and acceptance report 001

**Date:** 8 December 2026.  
**Status:** **Handover complete — awaiting owner acceptance of Workstream B slice and evidence milestone.**  
**Does not:** Accept IMPL packages, close R9/RES/P1-001/P1-003, or certify GATE-PROD.

**Supersedes for review:** `BOMI-WORKSTREAM-B-DELIVERY-REPORT-001.md`, `BOMI-FRONTEND-WORKSTREAM-B-COMPLETION-REPORT-001.md` (for closure posture only — those files remain historical evidence).

**Companion artefacts:** `BOMI-POST-R2-OPERATIONAL-STATUS-REPORT-001.md`, `BOMI-EVIDENCE-MILESTONE-OWNER-ACCEPTANCE-RECORD-001.md`, `BOMI-WORKSTREAM-C-EXECUTION-PLAN-001.md`.

---

## 1. Workstream B scope (authority)

From `BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md` § Workstream B:

1. Frontend audit + backlog  
2. Design system + `@bomi/ui`  
3. GATE-STAGING checklist  
4. R2 lifecycle (evidence bytes)  
5. Workers (pgmq / outbox)  
6. Observability (OTEL)  
7. Backup/restore  

Plus parallel **frontend product experience** (UX tranches, PWA shell, evidence UI, customer/operator login surfaces) documented in `BOMI-FRONTEND-WORKSTREAM-B-COMPLETION-REPORT-001.md`.

---

## 2. Deliverable classification

| Deliverable | Classification | Production verified | Notes |
| ----------- | -------------- | ------------------- | ----- |
| Frontend audit + backlog (`BL-xx`) | **Implemented + verified (local)** | Partial | Audit published; BL-01–02, 05–07, 09 done local |
| Design system + `@bomi/ui` | **Implemented + verified (local)** | Partial | Tokens, Card, shell |
| GATE-STAGING checklist doc | **Implemented** | **NOT RUN** | Checklist exists; not executed as gate |
| R2 adapter + presign + evidence HTTP | **Implemented + verified** | **PASS** | §POST-R2 §J.7; milestone record 001 |
| R2 bucket + CORS + Render env | **Owner-executed + verified** | **PASS** | Owner Cloudflare + Render |
| Hosted evidence grants + org fixture | **Owner-executed + verified** | **PASS** | SQL 1b/2 + grants script |
| Postgres outbox queue + worker code | **Implemented + verified (disposable)** | **NOT RUN** | `0015` SQL not on hosted; `BOMI_WORKER_MODE` not on Render |
| pgmq design / `0016` | **Documented / deferred** | **NOT RUN** | Design only |
| OTEL integration design + probe split | **Implemented (design + health)** | **NOT RUN** | Exporter not configured |
| Backup/restore rehearsal script | **Implemented + verified (disposable)** | **NOT RUN** | Hosted paired drill open |
| Customer Supabase Auth UX (BL-03/04) | **Implemented (dormant code)** | **BLOCKED** | No Vercel `SUPABASE_ANON_KEY` / flags |
| Registration + org provisioning | **Partial (register stub)** | **BLOCKED** | No secure provisioning path |
| Operator assurance login | **Implemented + verified** | **PASS** | Production + Playwright |
| Local screenshots (tranche-2) | **Implemented + verified (local)** | **NOT RUN** on prod | Local `next start` + pooler |
| Privileged finance/procurement write forms | **Blocked (grants)** | **BLOCKED** | `0017_hosted_operational_visual_grants` not run |
| Git push / deploy reconciliation | **Implemented** | Partial | See §5 deployment |
| Workstream B “complete” | **Awaiting owner acceptance** | — | Evidence milestone ≠ full B |

---

## 3. Evidence workflow milestone (summary)

**PASS** on production for assurance operator + business scope — full detail in POST-R2 §J–§K.

**Open within evidence UX:** no download button; session API used for GET verification.

---

## 4. Risks, limitations, residuals (unchanged unless noted)

| ID | Status | Workstream B impact |
| -- | ------ | ------------------- |
| **R9** | **OPEN** | Not closable via B |
| **RES-1–8** | **OPEN** | Inherited |
| **P1-001** | **OPEN** | Customer Auth UX deferred |
| **P1-003** | **OPEN** | App shell **200** without session |
| **`authority_limits`** | `not_enforced` | Unchanged |
| **RES-2 / PLAT-R2** | **Partially addressed** | Production bytes **PASS**; retention/DR drill still open |

Addendum recorded in `deferred-scope-register.md` (8 December 2026).

---

## 5. Deployment and environment status

| Component | URL / ID | Git SHA | Notes |
| --------- | -------- | ------- | ----- |
| GitHub `main` (local) | — | `1d3c30b` | Closure docs **uncommitted** local delta |
| GitHub `origin/main` | — | `1d3c30b` | At reconciliation time |
| Render API | `https://bomi-gtxf.onrender.com` | **Not proven** at `1d3c30b` via CLI | Last evidenced deploy tied to post-R2 passes |
| Vercel PWA | `https://bomi-murex.vercel.app` | **Not proven** | Ready deployment; dashboard SHA check open |
| Supabase | `wadhuazwjgyvdcfceunu` | N/A | Grants owner-executed |
| R2 bucket | `bomi-evidence-staging` | N/A | CORS verified |

---

## 6. Technical handover → Workstream C

### 6.1 Reuse as-is

- R2 presign adapter, evidence controllers, `EvidenceUploadField`, session proxy `/api/bomi/*`
- Design system, `AppFrame`, `DataPanel`, `EntityPicker` (partial)
- IMPL-017 onboarding (owner-accepted); operator assurance path
- Disposable test harnesses (`test:isolation`, outbox integration, `hosted-evidence-grants-assurance.mjs`)

### 6.2 Do not regress

- No self-grant SQL; use pooler `bomi_login` for grant writes
- No client `x-amz-meta` on browser PUT
- No weakening of 401/403 on evidence APIs

### 6.3 C prerequisites (foundational)

1. **Customer identity + tenant discovery** (BL-03/04) before default customer login  
2. **Organisation provisioning** linking Supabase `sub` → `user_accounts` → `tenant_memberships`  
3. **Operational grants** for finance/procurement write visuals (separate SQL proposal)

### 6.4 Concurrent with C (owner gates)

- Outbox `0015` + worker on Render  
- OTEL vendor + `BOMI_DEPENDENCY_PROBE`  
- Vercel SHA provenance check  

---

## 7. Owner decisions required

| # | Decision |
| - | -------- |
| 1 | Accept **evidence milestone** (`BOMI-EVIDENCE-MILESTONE-OWNER-ACCEPTANCE-RECORD-001.md`) |
| 2 | Accept **Workstream B handover** with open items in §2 |
| 3 | Approve **Workstream C execution plan** and first package (§8) |
| 4 | Authorise Vercel Supabase env for customer Auth |
| 5 | Authorise git commit/push of closure docs + any local code |
| 6 | Authorise hosted SQL for outbox / operational grants when scoped |

---

## 8. Recommended acceptance posture

- **Accept:** Evidence bytes milestone (§3) if owner agrees with POST-R2 §K.  
- **Do not accept:** Whole Workstream B as “complete” until workers, OTEL, customer Auth path, and staging gate execution are owner-verified or explicitly deferred.  
- **Proceed:** Workstream C per execution plan after decision #3.

---

## 9. Local verification (closure pass)

| Command | Result |
| ------- | ------ |
| `pnpm typecheck` | **PASS** |
| `pnpm --filter @bomi/server build` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| `npx jest apps/server/test/health.spec.ts` | **PASS** (4 tests) |
| Production evidence E2E | **PASS** (POST-R2 §J.6–J.7) |

---

*Agent did not push, deploy, or run additional hosted SQL in this closure pass.*