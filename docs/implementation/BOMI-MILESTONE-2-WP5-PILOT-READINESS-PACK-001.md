# Milestone 2 — WP5 Pilot readiness pack

**Not a go-live authorisation.** Gate F remains open until owner signs parallel run and training completion.

---

## 1. Daily operations walkthrough (draft)

Use **D Sams tenant** after WP3. Tick when executed in WP5 verification; owner witness initials.

| Sequence | Activity | Roles | BOMI surface |
|----------|----------|-------|----------------|
| 1 | Sign in + tenant select | Admin | Customer login |
| 2 | Review onboarding status | Admin | `/onboarding` |
| 3 | Access admin — confirm grants | Admin | `/management/access` |
| 4 | People — staff linked | Admin | `/management/people` |
| 5 | Bakery production (test batch) | Bakery lead | F&B ops PWA |
| 6 | Waste record | Bakery lead | F&B ops |
| 7 | Restaurant service (test order) | Restaurant lead | F&B ops |
| 8 | Inventory transfer (if Gate B defines) | Inventory | Inventory ops |
| 9 | Procurement receive (test PO) | Receiving | Domain write / ops |
| 10 | Finance journal view | Finance | Reporting / finance read |
| 11 | Evidence attach reference | Any authorised | Evidence |
| 12 | Manual daily close checklist (external) | Manager | Procedure — not BOMI lock |

**Excluded unless Gate A amended:** dispatch, return, POS, payment recording, stock count PWA.

---

## 2. Staff training checklist (owner-led)

| Module | Audience | Objective | Done |
|--------|----------|-----------|------|
| T1 | All | Login, tenant picker, sign-out | ☐ |
| T2 | Admin | Access page, templates, invites | ☐ |
| T3 | Bakery | Production + waste paths | ☐ |
| T4 | Restaurant | Service orders + settlement rules | ☐ |
| T5 | Inventory | Locations, moves, adjustments policy | ☐ |
| T6 | Finance | Invoice vs payment separation | ☐ |
| T7 | All | No offline mode; retry on error | ☐ |

---

## 3. Parallel operation plan (template)

| Week | BOMI | Parallel manual / external |
|------|------|----------------------------|
| 1 | Read-only + synthetic TEST transactions | Existing spreadsheets / tills unchanged |
| 2 | Limited write pilot (owner-approved SKUs) | Independent reconciliation daily |
| 3 | Expand roles per Gate B | Owner sign-off meeting |

---

## 4. Outstanding owner acceptance register (living)

| Item | Gate | Status | Owner sign-off date |
|------|------|--------|---------------------|
| Gate B validated | B | Open | |
| Opening stock count | B | Open | |
| Opening finance balances | B | Open | |
| Gate F pilot go-live | F | Open | |
| Dispatch/return policy | A | **Prohibited** (default) | |

---

## 5. GO / NO-GO for unrestricted live operations

**Technical configuration success alone is insufficient.** Require: WP4 pass, training T1–T7, parallel week 2 reconciliation, Gate F owner record.