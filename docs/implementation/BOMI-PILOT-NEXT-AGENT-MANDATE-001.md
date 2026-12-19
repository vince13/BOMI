# BOMI Pilot Closure — Next agent mandate (owner decisions, 18 Dec 2026)

**Programme status:** `CONDITIONAL PARTIAL FREEZE` — unchanged  
**Integration baseline (do not amend):** `f898a3b`, `91d04dd`, `4b34bca`, `1727e7f` on `origin/main`  
**SC-PAY:** Controlled deferral — no activation, no provider connect, no hosted DDL for payment go-live.

---

## 1. Owner decisions (binding)

| Decision | Status | Agent direction |
|----------|--------|-----------------|
| Docker cleanup | **Not approved** | Produce and maintain ranked shortlist only; **no deletion** until owner approves **exact** per-volume commands |
| Authenticated hosted walkthrough | **Approved** | Read-only browser UAT on murex + gtxf; screenshots; no writes to hosted data |
| Full pilot freeze / acceptance | **Deferred** | Requires **G1 green** + owner review of authenticated UAT evidence |
| Playwright 2/2 (local INV-OPS) | **Closed** | Does **not** close G1 or full pilot acceptance |
| Hosted API GET script 9/9 | **Historical** | Re-validate when API healthy (see §4) |

---

## 2. Acceptance sequence (strict order)

1. **Complete authenticated read-only browser UAT** (§3) — capture role, tenant, route, result, defects, screenshots.  
2. **Resolve Docker capacity** via owner-approved per-volume cleanup **or** another safe capacity fix (§5).  
3. **Rerun G1:** `node scripts/database/run-core-api-isolation.mjs` → **11/11** and `pnpm test:inv-ops-01-pilot-http` → **7/7**.  
4. **Re-run** `node scripts/hosted/hosted-pilot-readonly-uat.mjs` and confirm hosted browser UAT green.  
5. **Owner review** of all evidence and open defects.  
6. **Only then** consider full pilot freeze and acceptance.

**Out of scope:** Product features, SC-PAY activation, Render/Vercel env changes without owner approval, edits under `DSams Oven & Table/`, `zList/`, blanket `docker volume prune`.

---

## 3. Work package A — Authenticated hosted read-only UAT (approved)

### Environment

| Target | URL |
|--------|-----|
| PWA | `https://bomi-murex.vercel.app` (`BOMI_PRODUCTION_PWA_URL`) |
| API | `https://bomi-gtxf.onrender.com` (`BOMI_API_URL` on Vercel) |

### Auth (read-only)

- Mint HS256 JWT with `SUPABASE_JWT_SECRET` / issuer / audience from local `.env.local` (same as `scripts/hosted/mint-operator-hs256-jwt.mjs`).
- **Do not** rely on `/login?mode=operator` UI on production (`BOMI_OPERATOR_LOGIN_ENABLED` is false when `NODE_ENV=production`).
- Establish session via **`POST /api/session`** with `{ tenantId, token }` only (no order creation, no settings saves, no provider connect).

### Assured identities (pilot)

| Role | Subject UUID | Tenant |
|------|--------------|--------|
| Assurance admin | `66666666-6666-4666-8666-666666666666` | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Staging operator (SC-NOT / smoke; not “limited”) | `33333333-3333-4333-8333-333333333333` → UA `11111111-1111-4111-8111-111111111111` | tenant A — commerce operator; cross-tenant via API **403** |

### Routes to verify (GET / navigation only)

- `/storefront` — list / setup entry  
- `/storefront/[id]/preview` — authenticated preview  
- `/storefront/[id]/payments` — inspection UI only; assert no live secret material in DOM  
- `/orders` — workspace load (read-only)  
- `/store/[slug]` — **unauthenticated** public render (separate browser context)  
- Limited operator: `/storefront` — denied, redirect, or materially empty vs admin  

### Automation

```bash
node scripts/hosted/run-hosted-pilot-readonly-browser.mjs
```

Config: `apps/web/playwright.hosted-pilot-readonly.config.ts`  
Spec: `apps/web/tests/hosted-pilot-readonly-uat.spec.ts`  
Screenshots: `docs/implementation/frontend-screenshots/hosted-pilot-uat/`

### Reporting

Update `BOMI-PILOT-HOSTED-READONLY-BROWSER-UAT-001.md` and §WP02b in `BOMI-PILOT-CLOSURE-EVIDENCE-REGISTER-001.md` with pass/fail per route, HTTP codes, and defect IDs.

---

## 4. Work package B — Hosted API availability (blocker when down)

**Defect class:** `DEF-PILOT-HOSTED-API-UNAVAILABLE` — when `GET https://bomi-gtxf.onrender.com/health` returns **502** (HTML), all of the following are **BLOCKED**:

- `hosted-pilot-readonly-uat.mjs` (9/9 GET probes)  
- PWA `POST /api/session` (depends on API `/api/v1/tenants` and `/api/v1/auth/session`)  
- Authenticated browser UAT  

**Agent action when blocked:** Document timestamps and HTTP status; **do not** change Render deploy/env without owner approval. After API returns **200** on `/health` and `/health/grant-routing`, re-run §3 and API script. Use `render-assistant` / Render MCP only if owner authorizes infrastructure changes.

---

## 5. Work package C — Docker volume deletion shortlist (no execution)

**Deliverable:** `BOMI-PILOT-DOCKER-VOLUME-DELETION-SHORTLIST-001.md` (full inventory, not 80-row sample).

**Generator:** `node scripts/database/docker-volume-deletion-shortlist.mjs`

Each row must include: exact volume name (hash), volume ID from `docker volume ls -q`, container refs (running/stopped), created_at, last use from container inspect when attached, data class, recreatable, why disposable, **proposed `docker volume rm <name>`** (or blocked / container-first).

**Tiers:**

| Tier | Meaning |
|------|---------|
| A_SAFE_DISPOSABLE_CANDIDATE | No active attachment; orphaned test Postgres datadir pattern |
| B_REVIEW_STOPPED_CONTAINER | Stopped container still references volume — `docker rm <name>` then volume rm |
| C_UNCERTAIN | Manual review required |
| D_DO_NOT_DELETE | Non-exited attachment |

**Forbidden:** `docker volume prune`, deletion of unidentified volumes, any `docker volume rm` without owner sign-off on **exact** command lines.

**Owner batch review hint (18 Dec 2026 scan):** 264 volumes — 261 Tier A, 3 Tier B (`bomi-commerce-schema`, `bomi-sc-pay-r1-ownership`, `bomi-inv-ops-probe`). Owner may approve subsets (e.g. date-bounded Tier A only) rather than all 261.

---

## 6. Work package D — G1 (after approved cleanup only)

When owner approves and agent executes **only** approved deletions:

```bash
node scripts/database/run-core-api-isolation.mjs
pnpm test:inv-ops-01-pilot-http
```

Success criteria: **11/11** isolation checks and JSON `ok: true` for pilot HTTP **7/7**.

---

## 7. Gate truth table (do not over-claim)

| Gate | Current | Notes |
|------|---------|-------|
| G1 | **FAIL** | Docker ENOSPC until capacity fixed |
| G2 local INV-OPS Playwright | **PASS** | 2/2 — harness defect closed |
| G2/G1 hosted pilot HTTP | **FAIL/BLOCKED** | Same ENOSPC + API availability |
| Hosted GET UAT script | **Re-verify** | Was 9/9; **502** observed 18 Dec 2026 evening |
| Hosted browser UAT | **OUTSTANDING** | Blocked while API 502; harness ready post-session-POST fix |
| Full pilot acceptance | **NO** | Per owner deferral |

---

## 8. Commit discipline

- Keep existing integration commits intact; add **new** commits only for shortlist artefact, UAT harness/docs, mandate, and evidence updates.  
- No reopening commerce grant deploy work (`f898a3b`) or INV-OPS harness (`4b34bca`) unless owner reports regression.

**End of mandate.**