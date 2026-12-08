# BOMI — Frontend Implementation Tranche 1 Delivery Report 001

**Date:** 8 December 2026.  
**Authorisation:** Owner frontend tranche (BL-01–02, BL-05–07).  
**Git:** Local only — **`origin/main` = `db0643f`** (Workstream A published). UX + this tranche **not pushed** per owner boundary.

---

## 1. Scope delivered

| Backlog | Outcome |
| ------- | ------- |
| **BL-01** | Token v2 + `@bomi/ui` primitives (prior commit `673fb91` / `881608f` on local branch) |
| **BL-02** | **`AppFrame`** — sidebar groups, mobile drawer, tenant context header, sign-out |
| **BL-05** | **`EntityPicker`** + **`ApiForm` `entity` fields**; **workflow** task/recipient search; **management** staff/dept/employment pickers |
| **BL-06** | **`DataTable`** — readable columns, search, pagination, empty/unavailable states; **`DataPanel`** delegates to it |
| **BL-07** | **Dashboard** at `/` — real API metrics and tables (no fabricated analytics) |
| **Registration** | `/register` UI + **`POST /api/register`** contract (503 until `BOMI_REGISTRATION_ENABLED` + Supabase staging approved) |

---

## 2. UX defect disposition

| ID | Status |
| -- | ------ |
| UX-001 | **Partial** — register UI + API contract; hosted Auth **not** configured |
| UX-002 | **Partial** — interim operator login remains; tenant UUID on login until BL-03/04 |
| UX-003 | **Partial** — management + workflow updated; procurement/inventory/F&B still UUID-heavy |
| UX-004 | **Mitigated** — `columnLabel` + DataTable |
| UX-005 | **Open** — skeletons not added |
| UX-006 | **Closed** on dashboard — raw session UUID block removed |
| UX-007 | **Mitigated** — sidebar + mobile menu |
| UX-008 | **Mitigated** — AppFrame layout |
| UX-009 | **Open** — toasts |
| UX-010 | **Open** — background gradient reduced in tokens |

---

## 3. Key files

| Area | Paths |
| ---- | ----- |
| Shell | `apps/web/src/components/app-frame/*`, `(app)/layout.tsx`, `lib/app-session.server.ts` |
| Tables | `apps/web/src/components/DataTable.tsx`, `lib/column-labels.ts` |
| Pickers | `apps/web/src/components/EntityPicker.tsx`, `lib/entity-options.ts`, `WorkflowTaskActionForm.tsx` |
| Dashboard | `apps/web/src/app/(app)/page.tsx` |
| Auth middleware | `apps/web/src/middleware.ts` — protects `/` and app routes; `/login`, `/register` public |
| Register | `apps/web/src/app/register/page.tsx`, `api/register/route.ts` |

---

## 4. Tests

| Command | Result |
| ------- | ------ |
| `pnpm test -- tests/frontend/column-labels.spec.ts` | **PASS** |
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| Playwright onboarding | **Not re-run** (mac13 runner constraint may apply) |

---

## 5. Screenshots (capture locally after sign-in)

Run `pnpm --filter @bomi/web dev` then capture:

1. `/login` — card layout  
2. `/` — dashboard metrics + DataTables  
3. `/management` — entity picker forms  
4. `/workflow` — task search decision form  
5. `/register` — registration form  

Store under `docs/implementation/frontend-screenshots/tranche-1/` when capturing (gitignored optional).

---

## 6. Remaining backlog (continue Workstream C/D)

| ID | Item |
| -- | ---- |
| BL-03–04 | Supabase Auth UI + tenant picker (staging approval) |
| BL-08 | Onboarding review without revision UUID |
| BL-09 | Remaining module UUID → entity pickers |
| BL-10 | F&B pilot UI |
| BL-11–13 | Hospitality, a11y suite, offline/AI chrome |

---

## 7. Owner decisions

1. **Push** local branch (includes prior `673fb91`/`881608f` + this tranche) when reviewed?  
2. **Enable** registration on staging when Supabase Auth approved (`BOMI_REGISTRATION_ENABLED=true` + server wiring)?  
3. **Vercel deploy** for AppFrame/middleware experience?

---

## 8. Workstream B

Infrastructure work **unchanged** — no suspension. Coordinate Supabase Auth staging with registration handler before BL-03 live test.