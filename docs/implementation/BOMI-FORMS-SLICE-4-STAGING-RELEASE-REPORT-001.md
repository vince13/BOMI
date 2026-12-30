# BOMI Forms Slice 4 — staging release report

**Date:** 2026-12-30  
**Scope:** Hosted staging only (`wadhuazwjgyvdcfceunu`, Render `bomi-gtxf`, Vercel `bomi-murex`). **Not production sign-off.**

---

## 1. Verified on staging

| Area | Evidence | Status |
|------|----------|--------|
| Hosted migrations **0080–0086** | `BOMI-FORMS-SLICE-4-HOSTED-MIGRATION-APPLY-REPORT-001.md` | **Applied / verified** |
| Gate A local API + DB | `pnpm test:gate-a-local` → `gate_a_local_ok` | **Pass** |
| Render staging API | `buildCommit` **`e07063b`** on `origin/main` (through push of `732cb42`…`e07063b`) | **Live** |
| Gate B remote list APIs | PO documents / lines; **`purchaseOrderId` filter** → **HTTP 200** | **Pass** |
| Gate B PWA `/procurement` | `pnpm test:gate-b-hosted-pwa` **3/3** (slice-4 JWT session) | **Pass** |
| Gate B hosted HTTP integration | `HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-b-hosted` → **`gate_b_hosted_ok`** (6/6 Jest) | **Pass** (after harness fix; see §2) |
| PO line list Zod fix | `purchase-order-lines-query-schema.spec.ts` **3/3** | **Pass** |

**Application behaviour (unchanged, re-verified):** approval uses `workflow.approve` only; canonical posting on approve runs under the **reviewer’s** session and fails closed without `procurement.order`; retry via `post-canonical` after granting posting permissions; idempotency and tenant isolation enforced in remaining scenarios.

---

## 2. Defect resolved (Gate B harness)

| Class | Finding |
|-------|---------|
| **Application** | No defect. `reviewForm` → `postCanonicalForm` correctly requires `procurement.order` for PO posting; permission denial leaves `posting_failed` with audit fields. |
| **Test harness** | **Fixed.** Additive grants persisted on hosted reruns. Cleanup now deletes only **harness-tagged** `procurement.request` / `procurement.order` rows (owner = slice-4 submitter fixture) for the synthetic reviewer at the slice-4 business scope; legacy self-owned reviewer pollution removed once in `seed()`. Grants owned by other accounts (e.g. poster fixture) are untouched. |
| **Hosted environment** | Not a platform limitation—data retention exposed harness idempotency gap. No DB migration or seed script change required for the fix. |

**Pending commit:** harness + evidence only (no API redeploy required for green Gate B; Render remains **`e07063b`** until next push).

---

## 3. Repository commits

| Commit | Summary |
|--------|---------|
| `732cb42` | Gate B hosted verification harness |
| `e07063b` | PO line query Zod fix, PWA gate, staging docs |
| `28092c8` | Harness-tagged posting-grant reset for hosted integration idempotency |

**`SUPABASE_POOLER_SSL_NO_VERIFY`:** Opt-in for local pooler verification only; not on Render.

---

## 4. Recommended commands (staging)

```bash
pnpm exec jest apps/server/test/purchase-order-lines-query-schema.spec.ts
HOSTED_EXECUTION_APPROVED=1 pnpm test:gate-b-hosted
PLAYWRIGHT_CHROME=chrome pnpm test:gate-b-hosted-pwa
```

---

## 5. Remaining acceptance limitations

- Production launch and production sign-off **not** authorized.
- Full manual PO → GRN → invoice chain on a **production customer tenant** (e.g. D Sams) not covered by Gate B automation.
- `BOMI_CUSTOMER_TEST_*` rehearsal tenant lacks `procurement.read`—not procurement evidence unless explicitly scoped to login smoke.
- Supplier ↔ daily-expense vendor synchronisation out of scope.

---

## 6. Explicit non-goals

- Supplier ↔ daily-expense vendor synchronisation (separate business-party decision).
- Production deployment or production database changes.