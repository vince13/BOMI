# BOMI frontend page inventory (canonical)

**Programme:** Frontend Quality, Usability & Release-Readiness  
**Generated:** 19 December 2026 (WP01)  
**Source:** `apps/web/src/app/**/page.tsx`, `nav-config.ts`, `nav-access.ts`, middleware

**Totals:** **57** route entries · **9** area layouts · **6** route-level `loading.tsx` files

---

## Navigation map (authenticated workspace)

| Group | Routes |
|-------|--------|
| Overview | `/` |
| People & admin | `/management`, `/management/people`, `/management/access` |
| Operations | `/workflow`, `/forms`, `/forms/[id]`, `/evidence`, `/evidence/[id]`, `/reporting`, `/intelligence` |
| Finance & supply | `/finance`, `/finance/reconciliation`, `/procurement`, `/inventory`, `/assets` |
| Industries | F&B (4), Hospitality (5), Construction (4) — see below |
| Commerce | `/storefront`, `/storefront/[id]/*`, `/orders`, `/orders/[reference]` |
| Setup | `/onboarding` wizard (5 routes) |
| Account | `/account` |

**Public / unauthenticated:** `/login`, `/register`, `/auth/*`, `/f/[token]`, `/store/*`, `/storefront-studio`, `/forms/[id]/print`

**Orphan / demo (intentional, not in sidebar):** `/storefront-studio` (marketing sample), `/store/demo` (template demo)

---

## Inventory by area

Legend: **Status** — `Implemented` | `Partial` | `Demo` | `Blocked-backend`  
**Priority** — P0 (release-critical) · P1 · P2 · P3

### A — Shell, auth, onboarding (priority 1)

| Route | Page | Persona | Objective | Status | Priority | Known UX notes |
|-------|------|---------|-----------|--------|----------|----------------|
| `(app)/layout` + `AppFrameClient` | App shell | All signed-in | Navigate modules; mobile menu; access denied | Implemented | P0 | Strong base; tenant label readable (UUID in title attr only) |
| `/` | Dashboard | Owner, manager, operator | Daily starting point | Implemented | P0 | Commerce missing from quick links **fixed**; nested `<main>` **fixed** |
| `/login` | Sign in | All | Customer + operator auth | Implemented | P0 | Operator path hidden in production; customer-first copy |
| `/register` | Register | Invited user | Account creation | Partial | P1 | Gated by Supabase customer auth env |
| `/auth/callback` | OAuth/hash | All | Session completion | Implemented | P1 | Low visibility |
| `/auth/set-password` | Password set | Invited | Credential setup | Implemented | P1 | — |
| `/account` | Account | All | Session, tenant context | Implemented | P1 | — |
| `/onboarding` | Onboarding hub | Admin | New business setup | Implemented | P1 | Multi-step; UUID-heavy internal refs |
| `/onboarding/new` | Start onboarding | Admin | Create draft | Implemented | P1 | — |
| `/onboarding/[id]/*` | Wizard steps | Admin | Business, locations, review | Implemented | P1 | Sub-nav present |

### B — Management & access (priority 2)

| Route | Persona | Objective | Status | Priority | Notes |
|-------|---------|-----------|--------|----------|-------|
| `/management` | Admin | Hub | Implemented | P1 | Sub-nav |
| `/management/people` | Admin | Workforce | Implemented | P1 | Pickers vs raw UUIDs |
| `/management/access` | Admin | Grants, templates | Implemented | P0 | Dense; improved commerce grant hints (prior work) |

### C — Universal operations (priority 2)

| Route | Persona | Objective | Status | Priority |
|-------|---------|-----------|--------|----------|
| `/workflow` | Operator | Tasks/approvals | Implemented | P1 |
| `/forms` | Operator | Document list | Implemented | P1 |
| `/forms/[id]` | Operator | Document workbench | Implemented | P1 |
| `/evidence` | Assurance | Evidence list | Implemented | P2 |
| `/evidence/[id]` | Assurance | Detail/annotations | Implemented | P2 |
| `/reporting` | Manager | KPIs/exceptions | Implemented | P1 |
| `/intelligence` | Manager | AI read surfaces | Partial | P2 | Depends on `ai.read` / backend |

### D — Finance & supply chain (priority 2)

| Route | Persona | Objective | Status | Priority |
|-------|---------|-----------|--------|----------|
| `/finance` | Finance | Invoices/payments | Implemented | P1 |
| `/finance/reconciliation` | Finance | Matching | Implemented | P1 |
| `/procurement` | Operator | PO/receipts | Implemented | P0 | Pilot-tested HTTP |
| `/inventory` | Operator | Stock/levels | Implemented | P0 | Pilot-tested |
| `/assets` | Operator | Asset register | Implemented | P2 |

### E — Industries (priority 3)

| Route | Persona | Status | Priority |
|-------|---------|--------|----------|
| `/food-and-beverage` | F&B manager | Implemented | P2 |
| `/food-and-beverage/kitchen` | Kitchen | Implemented | P3 |
| `/food-and-beverage/service` | Service | Implemented | P3 |
| `/food-and-beverage/catalogue` | Manager | Implemented | P3 |
| `/hospitality` + sub (4) | Hotel ops | Implemented | P3 |
| `/construction` + sub (4) | Project ops | Implemented | P3 |

### F — Commerce (priority 2)

| Route | Persona | Objective | Status | Priority | Notes |
|-------|---------|-----------|--------|----------|-------|
| `/storefront` | Commerce op | List/create shops | Implemented | P0 | Hosted UAT PASS |
| `/storefront/[id]` | Commerce op | Setup hub | Implemented | P0 | Sub-nav |
| `/storefront/[id]/catalogue` | Commerce op | Products | Implemented | P0 | — |
| `/storefront/[id]/delivery` | Commerce op | Delivery rules | Implemented | P1 | — |
| `/storefront/[id]/appearance` | Commerce op | Branding | Implemented | P1 | — |
| `/storefront/[id]/preview` | Commerce op | Preview | Implemented | P0 | — |
| `/storefront/[id]/payments` | Owner | Payment inspection | Implemented | P1 | SC-PAY deferred — no connect |
| `/storefront/[id]/notifications` | Commerce op | Notifications | Implemented | P1 | Mock provider |
| `/orders` | Commerce op | Order list | Implemented | P0 | — |
| `/orders/[reference]` | Commerce op | Order detail | Implemented | P0 | — |
| `/store/[slug]` | Customer | Public shop | Implemented | P0 | Template env dependent |
| `/store/[slug]/orders/[reference]` | Customer | Tracking | Implemented | P1 | — |
| `/store/[slug]/notifications/opt-out` | Customer | Opt out | Implemented | P2 | — |
| `/storefront-studio` | Prospect | Demo/marketing | Demo | P3 | Not in app nav |
| `/store/demo` | Prospect | Sample storefront | Demo | P3 | — |

### G — Public forms

| Route | Persona | Status | Priority |
|-------|---------|--------|----------|
| `/f/[token]` | External | Implemented | P2 |
| `/forms/[id]/print` | Operator | Implemented | P3 |

---

## Duplicate / confusing destinations

| Issue | Detail | Treatment |
|-------|--------|-----------|
| Storefront studio vs real `/storefront` | Studio is public demo; operators use `/storefront` | Keep; add clearer cross-links from studio → sign-in (P2) |
| Double `<main>` on some commerce pages | Storefront shell adds inner `main` inside app `main` | Audit commerce layout (P1 a11y) |
| Profile menu → Forms | Shortcut duplicates nav | Acceptable shortcut |

---

## Missing global states

| State | Coverage |
|-------|----------|
| Route `loading.tsx` | `(app)`, `orders`, `login`, `register`, `f`, `storefront-studio` only |
| Route `error.tsx` | **None** at app level — rely on `Unavailable` panels |
| `not-found` | Per-route/store patterns |

---

## Recommended execution order (WP03)

1. **Dashboard** `/` — P0 *(in progress)*  
2. **App shell** — mobile nav, access-restricted, header *(regression pass)*  
3. **Login / register / account**  
4. **Management hub + access + people**  
5. **Inventory + procurement**  
6. **Storefront list + hub + preview**  
7. **Orders list + detail**  
8. **Workflow + forms**  
9. **Finance + reporting**  
10. **Remaining industry + evidence + intelligence**  
11. **Public store + opt-out**  
12. **Edge: onboarding wizard, print, demo routes**

---

## Dependencies & risks

| Risk | Mitigation |
|------|------------|
| Backend unavailable in local dev | Use mock API / disposable tests; document `Unavailable` as honest state |
| Permission matrix complexity | Never client-bypass; improve denied messaging only |
| SC-PAY deferred | Payments pages stay inspection-only |
| Two design dialects (`bomi-*` vs `bs-*` on storefront) | Consolidate gradually on commerce surfaces (WP04) |
| Pilot baseline tests | Do not weaken; add frontend programme tests separately |

**End of inventory.**