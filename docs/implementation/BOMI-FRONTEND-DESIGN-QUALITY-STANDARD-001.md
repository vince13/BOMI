# BOMI frontend design & quality standard

**Programme:** Frontend Quality (WP02)  
**Version:** 001 (19 December 2026)

---

## 1. Design foundation (preserve)

| Layer | Location | Notes |
|-------|----------|-------|
| Tokens | `packages/design-system/src/tokens.css` | Ink/paper/copper palette, spacing, radii, focus ring |
| Global | `apps/web/src/app/globals.css` | Imports tokens; body gradient |
| UI primitives | `packages/ui` (`Button`, `Input`, `Card`, `Field`) | Use for forms in non-commerce areas |
| Workspace components | `apps/web/src/components/*` | `PageHeader`, `SurfaceCard`, `DataTable`, `Callout`, app frame |
| Commerce storefront | `storefront/*`, `bs-*` classes on public/setup | **Second dialect** — converge toward tokens over time |

**Typography:** Display serif (`bomi-display`) for headings; system UI for body. One H1 per page via `PageHeader`.

---

## 2. Layout & rhythm

- Max content width: `max-w-6xl` in app shell main.
- Page header → optional quick actions → sections with `mb-8` / grid gaps `gap-4`.
- Prefer `SurfaceCard` for metric groupings; `DataTable` for tabular read models.
- Sticky app header; sidebar `w-64` desktop; drawer mobile.

---

## 3. Components (behavioural standard)

| Pattern | Standard |
|---------|----------|
| Buttons | Primary = ink fill; destructive = warn/danger text; always `bomi-focus-ring` |
| Forms | `@bomi/ui` fields; inline validation messages; no submit without label |
| Tables | `DataTable` with `empty=` copy; `testId` for automation |
| Permissions | `Unavailable` / access-restricted panel; never fake data |
| Loading | Route `loading.tsx` or skeleton where used; honest "unavailable" vs zero |
| Navigation | `filterNavGroups`; active state copper accent; `aria-current="page"` |

---

## 4. Accessibility

- Landmarks: **one** `<main>` per document (app shell owns main; pages use fragments).
- Focus visible (`--bomi-focus-ring`).
- Icon buttons: `aria-label` or visible text.
- Status: `role="alert"` for access denied; `role="status"` for session messages.
- Target: WCAG 2.1 AA contrast on text (copper on paper for eyebrows only — not body).

---

## 5. Responsive

- Breakpoints: Tailwind `sm` / `lg` (mobile menu &lt; `lg`).
- Tables: horizontal scroll or card fallback where implemented.
- Quick link grids: `sm:grid-cols-2` → `lg:grid-cols-4`.
- Verify **390px** and **1280px** before page acceptance.

---

## 6. Copy & business language

- Plain business English; avoid "assurance console" tone in operator UI.
- No raw UUIDs in primary labels (use pickers, names, emails; UUID only in `title`/debug).
- Operator login on production: customer path default; engineering path documented only.

---

## 7. Page acceptance checklist (WP03)

See mandate §3 — all criteria must pass before **ACCEPTED** in review register.

**End of standard.**