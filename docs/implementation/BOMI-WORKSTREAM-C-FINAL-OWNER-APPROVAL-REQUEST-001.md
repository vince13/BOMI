# BOMI — Workstream C final owner approval request (G-C4 + G-C5 consolidated)

**Prepared:** 9 December 2026. **Single gate** for remaining production acceptance blockers. Execute in order after local `main` includes C-PKG-06 (uncommitted at authoring time; see closure report SHA).

---

## 1. G-C4 — Hosted operational grants (finance / procurement / inventory)

### Action

Run the hardened G-C4 package against **hosted assurance** PostgreSQL and production API:

```bash
# Owner session — set DATABASE_URL / BOMI_API_URL / assurance JWT per BOMI-G-C4-OWNER-EXECUTION-REQUEST-001.md
node scripts/database/hosted-operational-grants-finance-procurement.mjs
node scripts/database/g-c4-postflight.mjs
node scripts/database/verify-g-c4-effective-permissions.mjs
```

### Expected result

- SQL postflight: exactly **12** active permission codes at assurance **business** scope; `missing: []`; no extras.
- API postflight: `foundCount: 12`; `authorizationProof` matches canonical G-C4 matrix.
- Live smoke (manual or scripted): journal post, supplier, requisition, PO, goods receipt, cross-user denial — per `BOMI-G-C4-OWNER-EXECUTION-REQUEST-001.md`.

### Verification

- Re-run `pnpm test:g-c4-postflight` (local helper parity).
- Production Playwright `test:e2e:domain-write` against live stack (optional after grants).

### Rollback

- Revoke inserted grants via documented SQL in postflight script appendix; no schema migration in G-C4 package.

### Risk

- Incorrect scope grants could widen write access; script is idempotent and checks exact codes only.

---

## 2. G-C5 — Vercel production deploy (PWA cutover)

### Action

1. **Commit and push** Workstream C closure commit (C-PKG-06, BL-05/08, registers, reports) to `main`.
2. Record **origin/main SHA** and **Vercel production deployment SHA**.
3. **Vercel:** deploy from repo root with existing env (`BOMI_API_URL`, Supabase customer auth vars).
4. Confirm Render API SHA exposes:
   - `GET /api/v1/operational/permissions/workflow-catalogue`
   - `GET /api/v1/operational/reporting/*` (after API deploy if bundled with same push)
5. **Production Playwright** (owner or CI with credentials):
   - `test:e2e:customer-auth-production` (or manual login checklist)
   - `test:e2e:operational`, `test:e2e:evidence`, `test:e2e:onboarding` per `BOMI-G-C5-DEPLOYMENT-PACKAGE-C-PKG-02-03-05-001.md`
   - Add `test:e2e:reporting` against production **only** if mock config is adapted — otherwise manual `/reporting` + `/finance/reconciliation` smoke.

### Expected result

- Customer login, tenant/business discovery, entity pickers, workflow operator flows, evidence download, reporting surfaces — no UUID-only primary UX.
- C-UX-4 writes succeed for assurance actor **after G-C4**.

### Rollback

- Vercel: promote previous deployment.
- Render: rollback deploy SHA if API regression.

### Risk

- Free-tier spin-down; evidence R2 depends on Render env (unchanged).

---

## 3. Optional — Reporting read grant for assurance customer

If dashboards must show beyond finance-derived metrics:

```sql
-- Postgres session per 0017 bootstrap pattern; business scope = assurance business UUID
-- Insert reporting.read at same node as G-C4 finance grants (owner executes)
```

Without this, `/reporting` returns permission denied for actors with only finance/procurement grants.

---

## 4. Explicit non-actions

- No Workstream D (`P11-FB-OPS-UI`) implementation.
- No weakening of authorization for tests.
- No `authority_limits.enforcement` activation.
- No R9 closure claimed.

---

**Owner decision requested:** Approve **§1** then **§2** (and §3 if reporting dashboards required in production).