# BOMI — Frontend Audit and Implementation Backlog 001

**Date:** 8 December 2026 (Workstream B — product experience).  
**Directive:** `docs/architecture/BOMI-PRODUCT-EXPERIENCE-DIRECTIVE-001.md`  
**Design target:** `docs/architecture/BOMI-DESIGN-SYSTEM-SPEC-001.md`

---

## 1. Executive assessment

| Dimension | Current state | Target |
| --------- | ------------- | ------ |
| **Visual polish** | Engineering prototype — serif global, minimal chrome, white/70 cards | Premium SaaS — structured shell, sans UI type, consistent elevation |
| **Navigation** | Horizontal scroll nav, 11 flat links | Grouped sidebar + contextual header |
| **Data display** | Raw column keys as headers (`owner_user_account_id`) | Human labels, formatting, links |
| **Forms** | `ApiForm` with **UUID text fields** for most references | Searchable entity pickers, scoped defaults |
| **Auth UX** | Operator JWT + **tenant UUID** (`/login`) | Email/password + tenant picker (Supabase Auth — coordinated) |
| **Registration** | **None** in PWA — seeds only | Name, email, verify, org create/invite |
| **Onboarding** | IMPL-017 functional wizard; optional org UUID field | Guided steps, no raw IDs |
| **Industry UI** | F&B/procurement/etc. share same prototype pattern | Same design system, domain copy |
| **Hospitality / Construction** | **No dedicated routes** (DB only) | Workstream D screens |
| **States** | `Unavailable`, basic empty strings | Standard loading/empty/error/success components |
| **Responsive** | Grids partially responsive; wide tables scroll | Mobile-first nav + table cards |
| **A11y** | Some `aria-label`, `sr-only` captions | Full keyboard paths, focus rings, contrast audit |
| **Charts** | Metrics as text only | Dashboard charts (phase C-UX-2+) |

**Verdict:** Functionally useful for assurance; **not commercially presentable** for D Sams pilot without Workstreams **C** + **D** UX.

---

## 2. Route and screen inventory

| Route | Screen | Auth | Primary purpose | UX maturity |
| ----- | ------ | ---- | --------------- | ----------- |
| `/` | Owner workspace | Session (optional — not middleware) | Metrics + panels | P1 — dense UUID columns |
| `/login` | Sign in | Public | HS256 + tenant UUID | P0 — operator-only |
| `/management` | Management | Middleware | Workforce + forms | P1 — UUID forms |
| `/finance` | Finance | Middleware | Journals + posting forms | P1 |
| `/procurement` | Procurement | Middleware | Requisitions/orders | P1 |
| `/inventory` | Inventory | Middleware | Stock movements | P1 |
| `/assets` | Assets | Middleware | Asset register | P1 |
| `/food-and-beverage` | F&B | Middleware | Catalog/orders | P1 |
| `/workflow` | Workflow | Middleware | Tasks/decisions | P1 |
| `/evidence` | Evidence | Middleware | Metadata + annotations | P1 |
| `/onboarding` | Onboarding list | Middleware | Draft sessions | P2 — better than modules |
| `/onboarding/new` | New draft | Middleware | Scope + optional org UUID | P2 |
| `/onboarding/[id]` | Draft hub | Middleware | Sections | P2 |
| `/onboarding/[id]/business` | Business identity | Middleware | Section forms | P2 |
| `/onboarding/[id]/locations` | Locations | Middleware | Section forms | P2 |
| `/onboarding/[id]/review` | Review/submit | Middleware | Revision UUID fields | P1 — UUID for review actions |

**Missing routes (approved product, no UI):** Hospitality operations, Construction operations, reporting dashboards, AI surfaces, settings/profile, invite acceptance, public sign-up.

---

## 3. Component inventory

| Component | Role | Issue |
| --------- | ---- | ----- |
| `AppShell` | Global chrome | No sidebar; exposes raw module list; homepage linked as “Owner” |
| `PageHeader` | Title block | Adequate; needs breadcrumbs/actions |
| `DataPanel` | Read table | Raw DB column names; modal detail is JSON dump |
| `ApiForm` | Write operations | UUID-first; dev-experience not operator/pilot |
| `LoginForm` | Auth | Tenant UUID + token paste |
| `JournalForm` | Finance | Specialised — OK pattern to extend |
| `OnboardingDraftSectionForm` | Onboarding | Reasonable structure |

**Shared design system:** `@bomi/design-system` tokens only — **no component library** until `packages/ui` (this programme).

---

## 4. Visual and interaction defects (prioritised)

| ID | Severity | Finding |
| -- | -------- | ------- |
| UX-001 | **Critical** | No end-user registration or email verification flow |
| UX-002 | **Critical** | Login requires tenant UUID — blocks normal users |
| UX-003 | **High** | 40+ form fields ask for **raw UUIDs** (management, workflow, supply, F&B) |
| UX-004 | **High** | Tables show internal column names (`actor_user_account_id`) |
| UX-005 | **High** | No loading skeletons — server components jump |
| UX-006 | **Medium** | Homepage shows raw session UUIDs in UI |
| UX-007 | **Medium** | Single horizontal nav — poor mobile ergonomics |
| UX-008 | **Medium** | Inconsistent page padding/max-width vs onboarding |
| UX-009 | **Medium** | No toasts — form errors only inline |
| UX-010 | **Low** | Decorative gradient background — acceptable if toned down under new shell |

---

## 5. Registration, identity and “unnecessary ID” investigation

### 5.1 Database (no government ID)

`user_accounts` (`0001`): `id`, optional `supabase_user_id` — **no** national ID, document, or KYC columns.

Workforce `members` use `legal_name` for people — operational HR record, not signup ID upload.

### 5.2 What users see today

| Step | What is asked | Necessary? | Remediation |
| ---- | ------------- | ---------- | ----------- |
| Login | Tenant UUID + JWT | **No** for product users — assurance only | Supabase Auth + membership discovery (`GET /tenants`) |
| Onboarding new | Optional organisation UUID | **Rarely** — should pick from list | Default tenant-wide; linker picker when needed |
| Onboarding review | Submitted revision UUID | **No** — should be context from list/detail | Pre-fill from route/state |
| Management “Add staff” | Existing user account UUID | **No** — should invite by email | Invite flow + pending membership |
| All operational forms | Entity UUIDs | **No** for humans — API still uses IDs | `EntityPicker` + server labels |

### 5.3 Target account journey (requires coordinated backend — Workstream B/C)

1. `POST` Supabase sign-up (email, password, name) — **new** API surface / Auth UI.  
2. Email verification (Supabase).  
3. BOMI: create or link `user_accounts` row on first session.  
4. Organisation create **or** invite token accept.  
5. IMPL-017 onboarding wizard (business setup) — **after** tenant exists.

**Security note:** Removing UUID paste **does not** remove server-side membership checks.

### 5.4 Verification tiers (future, documented only)

| Tier | When |
| ---- | ---- |
| Email verified | Default account |
| Org member | Invitation or create org |
| Business verification | High-value billing / regulated modules — **owner policy TBD** |
| Document KYC | **Only** if legal review mandates — **not** in default BOMI signup |

---

## 6. Prioritised implementation backlog

| Priority | ID | Workstream | Item | Depends |
| -------- | -- | ---------- | ---- | ------- |
| P0 | BL-01 | B/C | Design tokens v2 + `@bomi/ui` primitives | — | **Done (local)** |
| P0 | BL-02 | C | `AppFrame` shell (sidebar, user menu, tenant context) | BL-01 | **Done (local)** |
| P0 | BL-03 | C | Supabase Auth sign-up/sign-in UI (ADR-004 evolution) | Owner approves hosted Auth config |
| P0 | BL-04 | C | Remove tenant UUID from login — post-auth tenant select | BL-03, API |
| P1 | BL-05 | C | `EntityPicker` + replace UUID fields on management/workflow | List APIs | **Partial (local)** |
| P1 | BL-06 | C | `DataTable` with human labels + formatting | BL-01 | **Done (local)** |
| P1 | BL-07 | C | Dashboard redesign `/` | BL-02, BL-06 | **Done (local)** |
| P1 | BL-08 | C | Onboarding review — drop revision UUID entry | Onboarding API ids in page data |
| P2 | BL-09 | C | Finance/procurement/inventory form UX pass | BL-05 |
| P2 | BL-10 | D | F&B pilot screens (menus, orders, service) | BL-02, BL-05 |
| P2 | BL-11 | D | Hospitality routes (post P09 scope) | BL-02 |
| P3 | BL-12 | E | AI + offline indicators | BL-02 |
| P3 | BL-13 | F | Playwright a11y/responsive suite + pilot fixes | C/D milestones |

---

## 7. Dependencies on backend / infra (Workstream B)

| Frontend item | Backend / infra need |
| ------------- | -------------------- |
| BL-03/04 | Supabase Auth project settings, redirect URLs, email templates |
| BL-05 | Label/search endpoints or expand list APIs with `?q=` |
| BL-10 | F&B operational APIs (existing POST + reads) |
| Invite flow | New invitation tokens + email (Resend ADR-009) |

Frontend audit runs **in parallel** with R2, staging, workers — no serial gate beyond shared auth decisions.

---

## 8. Acceptance criteria (Workstream B UX slice)

- [x] This audit + backlog published  
- [x] Design system spec published  
- [x] `@bomi/ui` primitives (`packages/ui`) — **login** uses `Card` wrapper (pilot consumption)  
- [ ] Owner acknowledges BL-01–04 order for Workstream C kickoff  

**Next consolidated frontend report:** End of Workstream **C** phase C-UX-1 (shell + auth UX).