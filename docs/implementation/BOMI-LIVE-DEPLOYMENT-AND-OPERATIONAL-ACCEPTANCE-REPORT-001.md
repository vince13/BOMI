# BOMI — Live deployment and operational acceptance report 001

**Date:** 8 December 2026 (UTC).  
**Status:** **Partial live acceptance** — core API + PWA deployed and HTTP-assurance **PASS**; R2 bytes, customer Auth activation, hosted outbox SQL, and full operational write-path browser proof remain **BLOCKED** on owner credentials/SQL.

---

## 1. Executive summary

| Area | Status |
| ---- | ------ |
| Git push (reconciliation commits) | **PASS** — `773f887` on `origin/main` |
| Render API deploy | **PASS** — live at `https://bomi-gtxf.onrender.com`, deploy `dep-dcbv4h1ksfps73clkr20` |
| Vercel PWA | **PARTIAL** — `https://bomi-murex.vercel.app` serves prior build; CLI `vercel deploy --prod` **FAIL** (`Not authorized`); owner must deploy via Vercel dashboard/Git integration |
| Hosted HTTP assurance A2–A7 | **PASS** | 
| R2 evidence round-trip | **BLOCKED** — no `R2_*` on Render; `/health/ready` reports `r2_credentials: not_configured` |
| Customer Supabase Auth | **BLOCKED** — `SUPABASE_ANON_KEY` empty in owner `.env.local`; flags not set on Vercel |
| Outbox + worker (hosted) | **BLOCKED** — `0015` SQL not owner-executed; `BOMI_WORKER_MODE` not set |
| Operational write forms (browser) | **BLOCKED** — hosted grants/org nodes (owner SQL `0017` proposal) |
| Definition of done (directive §15) | **NOT MET** — see §17 |

---

## 2. Git and deployment references

| Item | Reference |
| ---- | --------- |
| Branch | `main` |
| Workstream A base | `db0643f` |
| Pushed reconciliation | `555cc59`, `8f61537`, `773f887` |
| Render live commit | `773f887a0239da044e95b32088d2bf434514f1d9` |
| Post-push implementation | `517e257` — health `DATABASE_URL_APP` fix, customer auth routes, outbox worker bootstrap, migration package (Render auto-deploy triggered) |

**Push:** `git push origin main` — **PASS** (2026-12-08T12:04:19Z).

---

## 3. Deployed URLs and hosting

| Layer | URL | Provider | Plan |
| ----- | --- | -------- | ---- |
| API | https://bomi-gtxf.onrender.com | Render (`srv-dcbdslflk1mc73d6v2qg`) | Free web, Docker, Frankfurt |
| PWA | https://bomi-murex.vercel.app | Vercel (`prj_vY7OYe7TR4baZX0whnuU7ixlI7kI`) | Production alias |
| Database | Supabase `wadhuazwjgyvdcfceunu` | Supabase hosted Postgres | Owner account |

**Render env (keys present):** `DATABASE_URL_APP`, `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE`.  
**Missing on Render:** `R2_*`, `BOMI_WORKER_MODE`, `BOMI_DEPENDENCY_PROBE`, OTEL endpoint.

---

## 4. Environment configuration evidence

**Command:** `curl https://bomi-gtxf.onrender.com/health/ready` (2026-12-08)

```json
{
  "status": "degraded",
  "kind": "configuration",
  "checks": {
    "database_url": "missing",
    "r2_credentials": "not_configured",
    "otel_exporter": "not_configured"
  }
}
```

**Note:** Readiness previously inspected `DATABASE_URL` only; app pool uses `DATABASE_URL_APP` (present on Render). **Code fix** prepared locally to report database config correctly. API behaviour is **PASS** (assurance uses DB); readiness JSON was **misleading** until redeploy.

**Operational:** `GET /health/operational` → `not_probed` for DB until `BOMI_DEPENDENCY_PROBE=1`.

---

## 5. R2 integration

| Check | Status |
| ----- | ------ |
| Bucket + Cloudflare credentials in workspace | **BLOCKED** — owner `.env.local` has empty `R2_ACCOUNT_ID` / keys |
| Render `R2_*` env | **NOT RUN** |
| Presign unit tests | **PASS** (local CI) |
| Browser upload → R2 → download | **NOT RUN** |

**Owner actions:** Create/select private bucket; set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` on Render; configure bucket CORS for PWA origin; run `scripts/r2/disposable-r2-roundtrip.mjs` then live evidence flow.

---

## 6. Supabase Auth and customer login

| Check | Status |
| ----- | ------ |
| Server JWT verify (HS256) | **PASS** (assurance + session) |
| Customer email UI | **PARTIAL** — implemented in repo; **disabled** until `BOMI_CUSTOMER_AUTH_ENABLED` + `SUPABASE_ANON_KEY` on Vercel |
| Registration API | **PARTIAL** — calls Supabase signup when `BOMI_REGISTRATION_ENABLED=true`; BOMI `user_accounts` provisioning still requires owner workflow |
| Operator assurance | **PASS** — `/login?mode=operator` (not customer default) |
| Tenant discovery without UUID paste (customer) | **PASS** (when auth enabled) — `/api/auth/customer/login` |

**Do not enable registration without organisation provisioning** (security).

---

## 7. Database migrations (owner-executed)

| Item | Status |
| ---- | ------ |
| Baseline migrations 0001–0016 | **PASS** (assurance/onboarding on hosted) |
| `0015_bomi_job_outbox.sql` | **NOT RUN** (owner) |
| `0016_pgmq_extension.sql` | **NOT RUN** (optional) |
| `0017_hosted_operational_visual_grants.sql` | **NOT RUN** (proposal) |

**Package:** `docs/operations/BOMI-HOSTED-LIVE-MIGRATION-PACKAGE-001.md`

---

## 8. Queue and worker

| Check | Status |
| ----- | ------ |
| Disposable Postgres integration tests | **PASS** |
| In-process worker bootstrap (`BOMI_WORKER_MODE=outbox`) | **IMPLEMENTED** (local commit; deploy pending) |
| Live enqueue → process → ack | **NOT RUN** — no outbox table on hosted DB |

---

## 9. Observability and health

| Endpoint | Live result |
| -------- | ----------- |
| `GET /health` | **PASS** 200 |
| `GET /health/ready` | **PASS** 200 body degraded (config gaps) |
| Structured HTTP logging | **PASS** (Render logs; worker events in tests) |
| OTEL export | **NOT CONFIGURED** |

---

## 10. Backup and recovery

| Check | Status |
| ----- | ------ |
| Local disposable rehearsal | **PASS** (`disposable-backup-rehearsal.mjs`) |
| Supabase hosted backup/PITR demo | **NOT RUN** (owner dashboard) |
| Production DR claim | **NOT MET** |

---

## 11. Live HTTP assurance (API)

**Command:** `BOMI_API_URL=https://bomi-gtxf.onrender.com node scripts/hosted/workstream-a-http-evidence.mjs`  
**Time:** 2026-12-08

| Case | Status |
| ---- | ------ |
| A2 auth session | **PASS** |
| A3 tenant isolation | **PASS** |
| A4 onboarding list | **PASS** |
| A5 onboarding create | **PASS** |
| A6 health | **PASS** |
| A7 reject unauthenticated onboarding | **PASS** |

---

## 12. Browser / PWA (production)

| Check | Status |
| ----- | ------ |
| HTTPS `/login` | **PASS** 200 |
| Authenticated app shell (operator JWT) | **PASS** (per WP05; re-verify after Vercel deploy of latest) |
| Customer email login | **BLOCKED** (env) |
| Evidence R2 upload UI | **BLOCKED** (API R2) |
| Finance/procurement write forms | **BLOCKED** (grants) |
| Screenshots (local reference) | `docs/implementation/frontend-screenshots/tranche-2/` |

**Industry modules:** F&B read surfaces deployed; hospitality/construction routes **not** in PWA nav (scope).

---

## 13. Security and tenant isolation

| Check | Status |
| ----- | ------ |
| Disposable `pnpm test:isolation` | **PASS** (2026-12-08 reconciliation) |
| `pnpm test:r9-disposable` | **PASS** |
| Live A3 assurance | **PASS** |
| Secrets in git | **PASS** (none committed) |
| R9 / RES residuals | **OPEN** — not closed by this deployment |

---

## 14. Outstanding defects and residuals

1. **R2 / RES-2** — bytes not stored; upload UI shows unavailable.  
2. **Customer Auth** — anon key + Vercel flags.  
3. **Registration provisioning** — no automated `user_accounts` + tenant creation.  
4. **Outbox SQL + worker env** — durable jobs.  
5. **Operational grants** — privileged PWA forms.  
6. **Health readiness** — `DATABASE_URL_APP` reporting (fix pending deploy).  
7. **R9** — unchanged; HTTP evidence does not replace criterion 7 hosted SQL attestation.

---

## 15. Paid services / expenditure

| Item | Notes |
| ---- | ----- |
| Render Free API | In use; cold start latency |
| Vercel | Existing production project |
| Cloudflare R2 | **Usage billing** — owner account; no new subscription initiated by agent |
| OTEL vendor | **NOT RUN** — would need approval if paid |

---

## 16. Rollback

| Layer | Action |
| ----- | ------ |
| Render | Redeploy previous commit in Dashboard or `git revert` + push |
| Vercel | Promote prior production deployment |
| Database | Supabase PITR / backup restore (owner only) |
| R2 | Delete test objects by prefix; bucket lifecycle per runbook |

---

## 17. Operational readiness assessment

**Overall:** **CONDITIONAL NO-GO** for directive §15 “definition of done.”

**GO** for: operator-assured API + PWA proxy, tenant isolation, onboarding HTTP paths, Workstream A + deployed frontend shell at production URLs.

**NO-GO** until owner completes: R2 credentials on API, Supabase anon customer auth on Vercel, hosted outbox migration + worker flag, operational grant SQL, and live R2 + customer-login browser verification.

**Next owner actions (ordered):**

1. Set Cloudflare R2 credentials on Render; verify upload/download in `/evidence`.  
2. Set `SUPABASE_ANON_KEY` on Vercel + `BOMI_CUSTOMER_AUTH_ENABLED=true`; test customer login with a **pre-linked** seed user.  
3. Execute `0015_bomi_job_outbox.sql`; set `BOMI_WORKER_MODE=outbox` on Render; enqueue test `health.ping` job.  
4. Execute tailored `0017` grants; re-test finance/procurement forms.  
5. Deploy pending commits (health fix, auth, worker) via push + Vercel/Render auto-deploy.  
6. Re-run this report’s live sections and upgrade statuses to **PASS** where evidenced.

---

*Evidence bundle: `BOMI-FRONTEND-WORKSTREAM-B-COMPLETION-REPORT-001.md`, `BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`, assurance script output above.*