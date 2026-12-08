# BOMI Design System Specification 001

**Date:** 8 December 2026.  
**Status:** Owner-directed baseline — implementation in `packages/design-system` + `packages/ui`.  
**Brand:** BOMI ink / paper / copper (existing). Reference finish: OkposiDigital / TechMaloo discipline — **do not copy external assets**.

---

## 1. Principles

| Principle | Application |
| --------- | ----------- |
| **Clarity** | One primary action per view; hierarchy obvious at a glance. |
| **Trust** | Show real data or explicit “unavailable” — never fake zeros. |
| **Density** | Operational tables readable on desktop; progressive disclosure on mobile. |
| **Consistency** | Same shell, spacing, and control behaviour in every module. |
| **Accessibility** | WCAG 2.2 AA target; keyboard + screen reader labels on all interactive patterns. |

---

## 2. Tokens (`@bomi/design-system`)

| Token group | Variables (examples) |
| ----------- | --------------------- |
| **Brand** | `--bomi-ink`, `--bomi-paper`, `--bomi-copper` |
| **Semantic** | `--bomi-surface`, `--bomi-surface-raised`, `--bomi-border`, `--bomi-text`, `--bomi-text-muted` |
| **Status** | `--bomi-good`, `--bomi-warn`, `--bomi-danger`, `--bomi-info` |
| **Typography** | `--bomi-font-display` (serif brand), `--bomi-font-ui` (system sans UI) |
| **Space** | `--bomi-space-1` … `--bomi-space-8` (4px scale) |
| **Radius** | `--bomi-radius-sm`, `--bomi-radius-md`, `--bomi-radius-lg` |
| **Shadow** | `--bomi-shadow-sm`, `--bomi-shadow-md` |
| **Breakpoint refs** | Documented: `sm` 640, `md` 768, `lg` 1024, `xl` 1280 (Tailwind defaults in web app) |

---

## 3. Typography

| Role | Font | Use |
| ---- | ---- | --- |
| **Display / marketing** | Iowan / Georgia stack | Product name, major page titles |
| **UI / data** | system-ui sans stack | Navigation, forms, tables, metrics |

Scale: `text-xs` 12px · `sm` 14 · `base` 16 · `lg` 18 · `xl` 20 · `2xl` 24 · `3xl` 30 (Tailwind mapping in web).

---

## 4. Core components (`@bomi/ui`)

| Component | Responsibility |
| --------- | ---------------- |
| `Button` | Primary, secondary, ghost, danger; loading state |
| `Input`, `Textarea`, `Select` | Labels, hints, errors, `aria-*` |
| `Field` | Label + control + error wrapper |
| `Card` | Raised surface, optional header/footer |
| `Badge` | Status chips (draft, submitted, unavailable) |
| `Stack`, `Inline` | Layout primitives |
| `AppFrame` | Shell slots: sidebar, topbar, content (replaces ad-hoc AppShell styling in C) |
| `DataTable` | Sortable operational table with empty/loading/error (successor to raw `DataPanel` table) |
| `PageHeader` | Title, description, breadcrumbs, actions |
| `EmptyState`, `ErrorState`, `LoadingState` | Standard UX states |
| `EntityPicker` | **Search/select records** — replaces raw UUID text fields for operators |

Charts: defer to Workstream C milestone 2 — use simple metric cards first.

---

## 5. Patterns

- **Navigation:** Persistent sidebar (desktop) + collapsible drawer (mobile); workspace sections grouped (Overview, Operations, Finance, Supply, Industries, Settings).  
- **Forms:** Scope selector as **named org nodes**, not UUID paste.  
- **Tables:** Sticky header, row actions, permission-denied as inline message not silent empty.  
- **Onboarding:** Stepper with saved progress; no canonical ID entry unless linking existing record.

---

## 6. Implementation phases (Workstream C backlog)

| Phase | Deliverable |
| ----- | ----------- |
| **C-UX-0** | Tokens + `@bomi/ui` primitives (this spec) |
| **C-UX-1** | New `AppFrame`, dashboard home, login/sign-up visual system |
| **C-UX-2** | Replace `ApiForm` UUID fields with pickers where list APIs exist |
| **C-UX-3** | Module pages: finance, procurement, inventory, workflow |
| **C-UX-4** | Onboarding wizard UX (keep IMPL-017 rules) |
| **C-UX-5** | F&B operational UI (Workstream D pilot) |

---

## 7. Out of scope for design system package

- Industry-specific branding (D Sams tenant config later).  
- Supabase Auth UI skin until auth backend coordinated (Workstream B/C boundary).  
- Charting library selection — owner approval if paid licence required.