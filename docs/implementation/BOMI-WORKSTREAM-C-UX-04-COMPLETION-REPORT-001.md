# BOMI — Workstream C-UX-04 completion report 001

**Date:** 9 December 2026 (UTC).  
**Package:** **C-UX-4** — Finance and procurement domain write (PWA + IMPL-015 APIs).  
**Depends on:** Accepted IMPL-007/008/015; operational PWA proxy; grants at exact node.

---

## 1. Delivered functionality

| Journey | UI | API | Persistence |
| ------- | -- | --- | ----------- |
| Open ledger account | `/finance` `ApiForm` | `POST /api/v1/business-control/finance/ledger-accounts` | `finance_ledger_accounts` |
| Post balanced journal | `/finance` `JournalForm` | `POST …/finance/journals` | `postFinanceJournal` / journals + lines |
| Record invoice | `/finance` `ApiForm` | `POST …/finance/invoices` | `finance_invoices` |
| Add supplier | `/procurement` | `POST …/procurement/suppliers` | `procurement_suppliers` |
| Create requisition | `/procurement` | `POST …/procurement/requisitions` | `procurement_requisitions` |
| Purchase order | `/procurement` | `POST …/procurement/orders` | `procurement_orders` |
| Goods receipt | `/procurement` | `POST …/procurement/goods-receipts` | `bomi.record_goods_receipt` + stock |
| Inventory prerequisites | `/procurement` `ProcurementPrerequisites` + `/inventory` | `POST …/inventory/items|locations` | inventory tables |

No new migrations. No hosted SQL executed.

---

## 2. Files changed (C-UX-4 delta)

| Path | Change |
| ---- | ------ |
| `apps/server/test/c-ux-04-domain-write-http-database.spec.ts` | Assurance-tenant disposable PG integration |
| `scripts/database/run-c-ux-04-disposable.mjs` | Docker PG16 + jest runner |
| `scripts/database/hosted-operational-grants-finance-procurement.mjs` | G-C4 idempotent grant script |
| `scripts/database/proposed/0018_…sql` | Owner SQL companion + postflight |
| `apps/web/src/components/ProcurementPrerequisites.tsx` | Item/location setup on procurement |
| `apps/web/src/app/(app)/procurement/page.tsx` | Integrated prerequisites |
| `apps/web/src/components/JournalForm.tsx` | `data-testid` for E2E |
| `apps/web/tests/domain-write-finance-procurement.spec.ts` | **UI contract** mock proxy tests only |
| `docs/implementation/BOMI-G-C4-OWNER-EXECUTION-REQUEST-001.md` | Owner gate |

**Unchanged:** C-PKG-02/03/05 code paths (registers only for C-PKG-05 provisional acceptance).

---

## 3. API contracts (strict)

- Bodies validated by `@bomi/validation` schemas on `BusinessControlController`.
- Session tenant/actor from JWT + `x-tenant-id`; client `tenantId` / `ownerUserAccountId` rejected (**400**).
- Permissions via `requirePermission` + DB triggers (`42501` → **403**).
- Journal imbalance → **400** `finance_journal_unbalanced`.
- Goods receipt does not create invoice/journal (IMPL-008 boundary preserved).

---

## 4. Permission and isolation checks

| Check | Evidence |
| ----- | -------- |
| `effective-permissions` lists finance/post + procurement/receive + inventory/move | `c-ux-04` test §1 |
| User B **403** on supplier + ledger create | `c-ux-04` test §4 |
| Operational reads reflect writes (suppliers, journals) | `c-ux-04` test §2–3 |
| IMPL-015 suite (alternate tenant) | Existing `business-control-food-http-database.spec.ts` |

---

## 5. Tests executed

| Command | Result |
| ------- | ------ |
| `pnpm --filter @bomi/web typecheck` | **PASS** (see commit verification) |
| `pnpm --filter @bomi/web build` | **PASS** |
| `pnpm test -- tests/web/evidence-display.spec.ts` (regression) | **PASS** |
| `node scripts/database/run-c-ux-04-disposable.mjs` | **PASS** when Docker available (5/5 jest) |
| `pnpm test -- apps/server/test/c-ux-04-domain-write-http-database.spec.ts` | **Skipped** without `DATABASE_URL_*`; **PASS** via disposable runner |
| `pnpm test:c-ux-04-disposable` | **PASS** — `Test Suites: 1 passed`; `Tests: 5 passed, 5 total` (~15s jest) |
| `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:domain-write` | **PASS** — 2/2 (journal ~42s cold proxy compile; supplier ~13s) |

Disposable jest summary:

```text
Test Suites: 1 passed, 1 total
Tests:       5 passed, 5 total
```

Domain-write Playwright summary:

```text
✓ finance journal write through PWA proxy (42.3s)
✓ procurement supplier write through PWA proxy (12.6s)
2 passed (1.7m)
```

---

## 6. Blockers and owner approvals (consolidated)

| Gate | Owner action | Blocks |
| ---- | ------------ | ------ |
| **G-C4** | Run `hosted-operational-grants-finance-procurement.mjs` with `BOMI_API_URL` + `HOSTED_ASSURANCE_ADMIN_JWT`; exit **0** only when `postflight.api` reports all **12** codes at business `…aaab` (see `g-c4-postflight.mjs`, `verify-g-c4-effective-permissions.mjs`) | Hosted/production finance+procurement **write** |
| **G-C5** | Authorise git push + Vercel deploy per `BOMI-G-C5-DEPLOYMENT-PACKAGE-C-PKG-02-03-05-001.md` | Production UI for C-PKG-02/03/05 |
| **Production C-UX-4 sign-off** | Live verification after G-C4 + G-C5 | Claiming hosted write E2E complete |

---

## 7. Acceptance recommendation

**Recommend provisional local acceptance** of **C-UX-4** for disposable-verified finance/procurement write journeys. **Not** production-complete until **G-C4** + **G-C5** and live smoke.

**C-PKG-05** remains **provisionally accepted** per owner directive (`442d8d1` + report preserved).

---

## 8. Commit

**SHA:** `94ea554` (`94ea554d5b1de2b155ba9578b4b93826c6e8727a`) on local `main` (not pushed).