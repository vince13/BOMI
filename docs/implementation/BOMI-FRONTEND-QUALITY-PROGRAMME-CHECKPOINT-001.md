# Frontend quality programme — first checkpoint report

**Date:** 19 December 2026  
**Mandate:** Owner Frontend Quality & Release-Readiness Programme

**Management tranche 2 (19 Dec 2026):** Scoped workforce edits, hub table UX, tenant time display, and audit scope filtering — see `BOMI-MANAGEMENT-WORKSPACE-TRANCHE-2-IMPLEMENTATION-REPORT-001.md`. `/management` review register to be updated on next page pass.

---

## 1. Deliverables created

| Document | Purpose |
|----------|---------|
| `BOMI-FRONTEND-PAGE-INVENTORY-001.md` | WP01 canonical 57-route inventory |
| `BOMI-FRONTEND-DESIGN-QUALITY-STANDARD-001.md` | WP02 quality framework |
| `BOMI-FRONTEND-PAGE-REVIEW-REGISTER-001.md` | Per-page status |
| `BOMI-FRONTEND-IMPROVEMENT-DECISION-LOG-001.md` | Decisions |
| `BOMI-FRONTEND-TEST-EVIDENCE-REGISTER-001.md` | Tests (pilot preserved) |
| `BOMI-FRONTEND-RELEASE-READINESS-REPORT-001.md` | Draft readiness |

---

## 2. Architecture assessment

- **Framework:** Next.js App Router; authenticated routes under `(app)/` with `AppFrame` + permission-filtered `NAV_GROUPS`.
- **Authorization:** Server-side API; `canAccessPath` / `filterNavGroups`; client shows `access-restricted` panel — **no bypass**.
- **Shared UI:** Strong workspace layer (`PageHeader`, `DataTable`, `SurfaceCard`); commerce uses additional `bs-*` / storefront components (dual dialect).
- **Design tokens:** Centralised in `@bomi/design-system`; copper/ink brand consistent in app shell.

---

## 3. Visual evidence

Existing baselines (pre-programme): `frontend-screenshots/tranche-2/`, `inv-ops-01/`, `hosted-pilot-uat/`.  
**New captures:** pending local `next start` pass for dashboard before/after (seq 1).

---

## 4. Highest-priority problems (P0/P1)

1. **Commerce discoverability** — dashboard omitted storefront/orders quick links *(addressed)*.
2. **Nested `<main>`** on workspace pages — storefront shell + some pages *(dashboard fixed; commerce layout audit next)*.
3. **Login operator UX** — UUID/token fields on operator path (engineering-only; production hidden) — OK for prod; improve customer-first onboarding copy (P1).
4. **`/management/access` density** — powerful but heavy; progressive disclosure (P1).
5. **Inconsistent loading/error** — few route-level `error.tsx` files (P2).
6. **Storefront `bs-*` vs `bomi-*`** — visual cohesion on commerce (P2, WP04).

---

## 5. Execution order

See inventory §Recommended execution order. **Next page:** complete dashboard **ACCEPTED** (visual + mobile) then **app shell** regression pass.

---

## 6. First implementation (done)

- `PageHeader` optional `eyebrow`.
- Dashboard: Commerce quick links, copy, landmark fix.

**Typecheck:** PASS.

---

## 7. Pilot protection

No pilot commits rewritten; SC-PAY deferral; no hosted changes; no push.

**End of checkpoint.**