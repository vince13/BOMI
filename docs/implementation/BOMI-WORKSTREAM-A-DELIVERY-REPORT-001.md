# BOMI — Workstream A Delivery Report 001

**Date:** 8 December 2026.  
**Scope:** Platform integrity and security — roadmap **STEP-02**, **STEP-05**, **STEP-09**.  
**Package registration:** **Not registered** (per owner directive — no IMPL-018 until boundary review).  
**Authorisation:** Owner directive 8 December 2026 (HS256 interim, hosted HTTP-only R9 evidence, no hosted SQL).

---

## 1. Executive summary

| Area | Outcome |
| ---- | ------- |
| **Git governance push** | `origin/main` = **`a066779`** (STEP-01 docs). |
| **R9 (STEP-02)** | **Bounded open** — disposable catalog matrix **PASS** (with documented **WP01 `hospitality_reference` exception**); hosted **HTTP** assurance **PASS** (A2–A7); **criterion 7** (Supabase catalog / TEMP under pooler roles) **not closed** — no hosted SQL executed per owner constraint. |
| **Auth (STEP-05)** | **ADR-004 interim** recorded; **operator runbook** + mint script; PWA **login UX** (exp hint, `next` redirect); **middleware** guards operational routes (addresses **P1-003** for app shell). |
| **Authority limits (STEP-09)** | **Specification** published — **`enforcement` remains `not_enforced`**. |
| **RES-1–8** | **Reclassified** — unchanged open inherited boundaries; no new waivers (§6). |

**Proposed owner acceptance:** Accept Workstream A deliverables as **technically complete** subject to **R9 criterion 7** remaining open until owner-authorised read-only catalog inspection on hosted Supabase.

---

## 2. Roadmap traceability

| STEP | Requirement | Evidence |
| ---- | ----------- | -------- |
| **02** | Hosted R9 verification | §3 — matrix + HTTP |
| **05** | Auth productization | §4 — runbook, middleware, scripts |
| **09** | Authority limits spec | `docs/architecture/BOMI-AUTHORITY-LIMITS-SPECIFICATION-001.md` |

---

## 3. R9 verification (STEP-02)

### 3.1 Disposable PostgreSQL 16.6 matrix

**Command:** `pnpm test:r9-disposable` → `scripts/database/r9-wp01-disposable-matrix.mjs`  
**Baseline:** Migrations/policies `0001`–`0016` (same stack as hosted head `ONBOARDING_THROUGH_0016`).

| Check ID | Result |
| -------- | ------ |
| R9-C1-TEMP-revoked | **PASS** — `public`, `bomi_app`, `bomi_login` no `TEMP` |
| R9-C2-C4-helper-EXECUTE-search_path | **PASS** — sample internal helpers |
| R9-WP01-hospitality_reference-exception | **PASS (documented)** — `GRANT EXECUTE` to `bomi_app` per `0014_r9_hardening.sql` |
| R9-C8-temp-table-blocked | **PASS** — `SET ROLE bomi_app` cannot `CREATE TEMP TABLE` |
| R9-C8-direct-helper-blocked | **PASS** — `construction_reference` direct call `42501` |
| R9-C5-C6-chain-triggers | **PASS** (by reference) — full chains in `pnpm test:isolation` |

### 3.2 Hosted evidence (HTTP only — no SQL)

**Command:** `pnpm test:hosted-assurance` → `scripts/hosted/workstream-a-http-evidence.mjs`  
**API:** `https://bomi-gtxf.onrender.com`  
**Date:** 8 December 2026

| ID | Result |
| -- | ------ |
| A2-auth-session | **PASS** |
| A3-tenant-isolation | **PASS** |
| A4-onboarding-list | **PASS** |
| A5-onboarding-create | **PASS** |
| A6-health | **PASS** |
| A7-reject-no-token-onboarding | **PASS** |

**Indirect implication:** Pooled Nest → Postgres session path accepts `bomi_app` operations for seeded tenant; cross-tenant requests fail closed.

### 3.3 IMPL-014 §6 criteria disposition

| # | Criterion | Disposable | Hosted (no SQL) |
| - | --------- | ---------- | ---------------- |
| 1 | Effective privileges / TEMP | **PASS** | **Not verified** (catalog) |
| 2 | SECURITY DEFINER vs INVOKER | **PASS** (sample) | **Not verified** |
| 3 | EXECUTE revoked for request roles | **PASS** (except WP01 hospitality) | **Not verified** |
| 4 | `search_path=pg_catalog` | **PASS** (sample) | **Not verified** |
| 5 | Chained triggers | **PASS** via isolation harness | **Partial** (HTTP only) |
| 6 | Reporting/AI regression helpers | **PASS** (sample) | **Not verified** |
| 7 | **Supabase pooler + TEMP under managed roles** | N/A | **OPEN** — requires owner-authorised read-only catalog query or dashboard export |
| 8 | Adversarial bypass | **PASS** (TEMP + direct definer) | **Partial** (HTTP authZ) |

**R9 status recommendation:** Remain **OPEN** with **narrower bounds**: disposable + HTTP behavioural evidence **PASS**; **close criterion 7** only after hosted catalog evidence.

---

## 4. Authentication (STEP-05 / ADR-004)

| Deliverable | Path |
| ----------- | ---- |
| ADR-004 interim ruling | `docs/decisions/README.md` (§ADR-004) |
| Operator runbook | `docs/operations/operator-authentication-runbook.md` |
| JWT mint utility | `scripts/hosted/mint-operator-hs256-jwt.mjs` |
| PWA login | `apps/web/src/app/login/page.tsx`, `LoginForm.tsx` (exp hint, `next`) |
| Route protection | `apps/web/src/middleware.ts` — operational prefixes require session cookies |

**Unchanged:** HS256 verifier implementation (`apps/server/src/infrastructure/auth/verify-supabase-jwt.ts`). **Not introduced:** JWKS, Supabase Auth UI, anon key in browser.

**P1-001:** Mitigated to **documented operator procedure** — not full end-user Supabase Auth.

---

## 5. Authority limits (STEP-09)

Specification only: `docs/architecture/BOMI-AUTHORITY-LIMITS-SPECIFICATION-001.md`.  
**No migration**, no activation, no HTTP behaviour change.

---

## 6. RES / security residual reassessment

| ID | Class | Workstream A action |
| -- | ----- | ------------------- |
| **R9** | Platform security | Bounded disposition (§3) |
| **RES-1** | Session actor / `bomi_app` trust | Documented in runbook; unchanged |
| **RES-2** | Evidence bytes / R2 | **Deferred** — Workstream B |
| **RES-3–8** | DB-owner flags | **Unchanged** — inert for `bomi_app` online runtime |
| **P1-003** | Public app shell | **Mitigated** — middleware redirects unauthenticated operational routes |
| **Playwright mac13** | Test env | **Unchanged** — not claimed |
| **IMPL002-EX** | CI | Optional: push triggers `foundation.yml` when app commit pushed |

---

## 7. Tests executed

| Command | Result |
| ------- | ------ |
| `jest verify-supabase-jwt.spec.ts` | **10/10 PASS** |
| `pnpm typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** (middleware included) |
| `pnpm test:r9-disposable` | **PASS** (8 Dec 2026) |
| `pnpm test:hosted-assurance` | **PASS** (8 Dec 2026) |
| `pnpm test:isolation` | **Not re-run** this session (prior acceptance + R9 disposable adversarial checks reference it) |

---

## 8. Files changed (summary)

- `scripts/database/r9-wp01-disposable-matrix.mjs` (new)
- `scripts/hosted/mint-operator-hs256-jwt.mjs`, `workstream-a-http-evidence.mjs` (new)
- `docs/operations/operator-authentication-runbook.md` (new)
- `docs/architecture/BOMI-AUTHORITY-LIMITS-SPECIFICATION-001.md` (new)
- `apps/web/src/middleware.ts`, `LoginForm.tsx`, `login/page.tsx`
- `docs/decisions/README.md`, `package.json` (scripts)
- This report

---

## 9. Deployment / operational notes

- **No production deploy** performed.
- **No hosted SQL**, migration apply, or credential rotation.
- **Application commit** is local until owner authorises push/deploy.
- PWA middleware behaviour requires **deploy to Vercel** to affect production URL.

---

## 10. Owner decisions requested

1. **Accept Workstream A** as technically complete with **R9 criterion 7 OPEN**?
2. **Authorise** read-only hosted catalog inspection for R9-7 (separate session) or accept bounded-open R9 until staging gate?
3. **Authorise git push** of application/docs changes and optional Vercel deploy for middleware/login?
4. **Approve authority-limits activation** scope for a **future** package (not Workstream A)?

---

## 11. Proposed package boundary (for IMPL registration review)

**Suggested title:** Platform integrity and security (Workstream A closure).  
**In:** R9 evidence artefacts, auth runbook + PWA guardrails, authority limits spec, scripts.  
**Out:** R2, workers, staging provisioning, Supabase Auth UI, JWKS, `authority_limits` activation, industry modules.

**STEP status after owner acceptance:** 02 → **bounded closed** or **open(7)**; 05 → **technically complete**; 09 → **technically complete**.