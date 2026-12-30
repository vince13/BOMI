# BOMI Forms Slice 4 — staging release report

**Date:** 2026-12-30  
**Scope:** Hosted staging only (`wadhuazwjgyvdcfceunu`, Render `bomi-gtxf`, Vercel `bomi-murex`). **Not production sign-off.**

---

## 1. Verified on staging

| Area | Evidence | Status |
|------|----------|--------|
| Hosted migrations **0080–0086** | `BOMI-FORMS-SLICE-4-HOSTED-MIGRATION-APPLY-REPORT-001.md` | **Applied / verified** |
| Gate A local API + DB | `pnpm test:gate-a-local` → `gate_a_local_ok` | **Pass** |
| Gate B deploy revision | Render `buildCommit` **c47d5a8** (includes **2b64910**) | **Live** |
| Gate B full posting chain on hosted Postgres | `pnpm test:gate-b-hosted` → `gate_b_hosted_ok` (HTTP spec) | **Pass** |
| Gate B remote list APIs | PO documents/lines **200** (unfiltered) | **Pass** |
| Gate B PWA `/procurement` | `pnpm test:gate-b-hosted-pwa` (3/3) with slice-4 session | **Pass** |
| Filtered `purchaseOrderId` validation fix | `purchase-order-lines-query-schema.spec.ts` + HTTP spec assertions | **Fixed locally** (await deploy) |

**Operational chain exercised on hosted DB (HTTP integration):** multi-line PO → submit → approve → canonical post (incl. retry/failure) → procurement headers/lines → GRN → supplier invoice; permission separation; tenant isolation; revision conflict; document links.

---

## 2. Outstanding before “full Slice 4 acceptance”

| Item | Notes |
|------|--------|
| **Deploy filtered-line fix** | Zod `.strict()` + `.and()` rejected `purchaseOrderId` (HTTP **400** on staging until next API deploy). Code fix: `purchaseOrderLinesQuerySchema` via `.extend()` on shared base. |
| **Re-run remote filtered smoke** | After deploy: `pnpm test:gate-b-hosted` must show `lines_filtered_status: 200`. |
| **Customer-account PWA path** | `BOMI_CUSTOMER_TEST_*` lands on “Pooler Rehearsal Tenant A” without `procurement.read` (access restricted). Default PWA gate uses **slice-4 rehearsal JWT session** (seeded on hosted). Optional `BOMI_GATE_B_PWA_CUSTOMER=1` for real customer login smoke only. |
| **Full manual UX chain on production customer tenant** | PO → approve → post → GRN → invoice in browser for a **production-like** member (e.g. D Sams) not automated in this gate. |
| **Production** | Explicitly **not** authorized. |

---

## 3. Repository / tooling commits (review before push)

Pending on `main` after `c47d5a8`:

- `732cb42` — Gate B harness + pooler TLS helper (`SUPABASE_POOLER_SSL_NO_VERIFY` **local only**; commented in `database-pool.ts`).
- **Working tree** — filtered-line Zod fix, regression tests, PWA gate spec, consolidated docs (this report).

**`SUPABASE_POOLER_SSL_NO_VERIFY`:** Only for laptop→Supabase pooler verification. **Do not set on Render.**

---

## 4. Recommended commands (staging)

```bash
pnpm exec jest apps/server/test/purchase-order-lines-query-schema.spec.ts
HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-b-hosted    # after API deploy with Zod fix
PLAYWRIGHT_CHROME=chrome pnpm test:gate-b-hosted-pwa   # after gate-b HTTP seed / slice-4 data
```

---

## 5. Explicit non-goals

- Supplier ↔ daily-expense vendor synchronisation (separate business-party decision).
- Production deployment or production database changes.