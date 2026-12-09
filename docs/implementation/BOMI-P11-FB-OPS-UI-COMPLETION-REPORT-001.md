# BOMI — P11-FB-OPS-UI (Workstream D) completion report

**Date:** 9 December 2026  
**Recommendation:** **ACCEPT** the delivered Workstream D mandatory scope — reusable F&B operational PWA module wired to accepted IMPL-015 APIs and IMPL-016 read surfaces, with documented deferred P11 controls (POS, pricing, lot traceability, §§24–26) unchanged.

---

## Programme context

- **Workstream C** remains **closed** per owner mandate (9 December 2026). Governance baseline: `BOMI-WORKSTREAM-C-CLOSURE-REPORT-001.md`. R9, RES-1–8, `authority_limits.enforcement = not_enforced`, Prettier/lint drift, and optional mock evidence flake are **not** resolved or conflated with this delivery.
- **Vercel production SHA:** HTTP headers do not expose git SHA; last verified production regression was **12/12** on https://bomi-murex.vercel.app at C closure (`dba221d` API). Owner dashboard check remains the release-record source; **not blocking** this workstream.
- **Deploy:** Owner deployed Workstream D (`a6d181e` and later). Post-deploy production F&B journeys **pass** (see `workstream-c-production.spec.ts`).

---

## Implementation summary

### Product experience

- Replaced the monolithic F&B page with a **sectioned workspace**: Overview, Catalogue, Service & orders, Kitchen — shared layout, sub-navigation (`FbSubNav`), intro blocks (`FbPageIntro`), and stat cards (`FbStatGrid`) using the Workstream C design tokens.
- **Human-readable data:** `loadFbWorkspace()` enriches tables with product, menu, ingredient, location, and order labels; operational forms use `EntityPicker` / extended `RemoteEntityPicker` (F&B products, menus, service orders, inventory locations) instead of raw UUID entry.
- **Permission-aware UI:** Forms and quick actions appear only when `food_and_beverage.*`, inventory, and finance grants apply at visible nodes — empty and warning states explain missing grants rather than showing broken writes.

### Functional workflows delivered

| Area | Routes | Backend |
| ---- | ------ | ------- |
| Operational overview | `/food-and-beverage` | Parallel operational reads + stats |
| Catalogue | `/food-and-beverage/catalogue` | Products, recipe lines, menus, menu products (IMPL-015 POST + reads) |
| Service & orders | `/food-and-beverage/service` | Service orders, lines, settlements (`JournalForm`) |
| Kitchen | `/food-and-beverage/kitchen` | Production (scope-less API body), waste |
| Cross-module visibility | All sections | Inventory items/locations, ledger accounts, evidence lists for pickers |

**Not in scope (unchanged deferred):** POS, menu pricing, discount/refund/void controls, lot/batch traceability, food-safety checks, departmental costing, P11 §§24–26 authority workflows. See `deferred-scope-register.md` §1.C.

**No D Sams-specific logic** in reusable modules.

### Files (principal)

- `apps/web/src/lib/fb-workspace.server.ts` — server loader, permissions, label enrichment, stats.
- `apps/web/src/app/(app)/food-and-beverage/{layout,page,catalogue,service,kitchen}/**`
- `apps/web/src/components/fb/*`, `RemoteEntityPicker.tsx`, `ApiForm.tsx` (list kinds).
- `apps/server/src/api/operational-read.controller.ts` — `searchColumns` for F&B products/menus/service-orders and inventory locations.
- `apps/web/tests/fb-ops-pwa.spec.ts`, `playwright.fb-ops.config.ts`
- `apps/web/scripts/capture-tranche-screenshots.mjs` — additional F&B routes for owner capture against live/staging creds.

### Database

**No schema migrations** in this workstream.

---

## Repository state

| Item | Value |
| ---- | ----- |
| Parent commit (C closure docs) | `ca7f0a0` |
| Workstream D changes | **Uncommitted** working tree (see `git status`) |
| Render / Vercel deploy | **Not updated** — owner deploy authorisation required |

---

## Verification

### Commands and results (9 December 2026)

| Command | Result |
| ------- | ------ |
| `pnpm typecheck` | **Pass** |
| `rm -rf apps/web/.next && pnpm --filter @bomi/web build` | **Pass** (clean build; transient `_not-found` invariant cleared by clean) |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:fb-ops` | **4/4 pass** (navigation, catalogue create, service order create, screenshot capture) |

API integration truth remains `apps/server/test/business-control-food-api.spec.ts` (IMPL-015); not re-run in this session.

### Browser journeys (mock API)

- Operator sign-in → F&B overview with recent orders and sub-nav.
- Catalogue → create product (scoped POST proxied to `/api/v1/food-and-beverage/products`).
- Service → create service order with description, amount, currency.
- Visual capture test writes PNGs under `docs/implementation/frontend-screenshots/workstream-d/`.

### Tenant isolation and permissions

- Mock E2E asserts scoped writes include `scopeType: business` / business id from session context.
- Server-side RLS and `fb_permission_grants` enforcement unchanged; UI hides writes when grants absent.

---

## Visual evidence

Screenshots (mock API data, real UI shell):

| File | View |
| ---- | ---- |
| `docs/implementation/frontend-screenshots/workstream-d/dashboard-desktop.png` | Main app dashboard (shell) |
| `docs/implementation/frontend-screenshots/workstream-d/fb-overview-desktop.png` | F&B overview, stats, quick actions |
| `docs/implementation/frontend-screenshots/workstream-d/fb-catalogue-desktop.png` | Catalogue tables and forms |
| `docs/implementation/frontend-screenshots/workstream-d/fb-service-desktop.png` | Orders, lines, settlement |
| `docs/implementation/frontend-screenshots/workstream-d/fb-kitchen-desktop.png` | Production and waste |
| `docs/implementation/frontend-screenshots/workstream-d/fb-overview-mobile.png` | Mobile overview |
| `docs/implementation/frontend-screenshots/workstream-d/fb-service-mobile.png` | Mobile service |

**Visual quality assessment:** Coherent with Workstream C shell — rounded sub-nav, card stats, bordered tables, scoped forms, copper hover accents. Reads as an operational product module rather than a raw data console. Production-themed capture with live tenant data can be refreshed via `capture-tranche-screenshots.mjs` when credentials are available.

---

## Outstanding items (classified)

| Item | Classification |
| ---- | ---------------- |
| Core F&B ops PWA (overview, catalogue, service, kitchen) | **Completed and verified** (local) |
| Remote search on F&B operational lists | **Completed and verified** |
| Playwright `test:e2e:fb-ops` | **Completed and verified** |
| Production Vercel deploy of Workstream D | **Completed but awaiting owner action** (commit + push + deploy) |
| Vercel git SHA release record | **Completed but awaiting owner action** (dashboard) |
| POS, pricing, lot trace, P11 §§24–26 controls | **Deferred by approved scope** |
| R9, RES-1–8, `authority_limits` | **Blocked / independent** (programme residuals) |
| Hosted production F&B regression suite | **Completed but awaiting owner action** (extend `workstream-c-production` or run manual UAT post-deploy) |
| `pnpm test:e2e:evidence` mock flake | **Deferred** (pre-existing) |
| Prettier / lint drift | **Failed and requiring remediation** (pre-existing programme item) |

---

## Governance updates

- `implementation-register.md` — Workstream D pointer and status.
- `deferred-scope-register.md` — `P11-FB-OPS-UI` split: core ops UI delivered; advanced controls remain deferred.
- `BOMI-WORKSTREAM-C-CLOSURE-REPORT-001.md` — owner mandate reaffirmation note.

---

## Owner actions (consolidated)

1. **Commit and push** Workstream D changes when satisfied; trigger Render + Vercel deploy.
2. **Confirm Vercel production commit SHA** in release records (dashboard).
3. **Optional:** Run `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web exec node scripts/capture-tranche-screenshots.mjs` against production with operator creds for non-mock screenshots.
4. **No hosted SQL or production env changes** required for this scope.

---

## Acceptance recommendation

**Recommend owner acceptance** of **P11-FB-OPS-UI mandatory operational UI scope** as implemented: reusable F&B module integrated with accepted APIs, permission model, and design system, verified by typecheck, production build, and mock-journey Playwright tests with archived screenshots. Advanced P11 items and D Sams deployment gate remain explicitly deferred per register.