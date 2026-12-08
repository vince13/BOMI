# BOMI — Product Experience, Frontend Quality and User Onboarding Directive 001

**Status:** Owner-directed programme requirement (8 December 2026).  
**Applies to:** Workstreams **B**, **C**, **D**, **E**, **F** and roadmap **STEP-01–16** (product layer).  
**Parent:** `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md`, `docs/architecture/BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md`.  
**Does not:** Authorise D Sams Gate B, production go-live, or weaken tenant isolation / authZ.

---

## 1. Owner direction

BOMI’s frontend is **not** complete because routes and APIs function. The product must feel like a **premium, commercially credible SaaS**: polished, intuitive, consistent, responsive, and easy to operate.

Frontend design and implementation **progress alongside** backend workstreams — not after all backend work finishes.

---

## 2. Workstream integration

| Workstream | Frontend obligation |
| ---------- | ------------------- |
| **B** | Full **frontend UX audit** + consolidated improvement spec, design-system proposal, route inventory, prioritised backlog, dependency map (parallel to infra). |
| **C** | **Principal redesign** — shell, dashboard, design system components, core operational screens, onboarding UX, responsive layouts. |
| **D** | Industry modules (F&B first for D Sams) using **same** design system — not separate apps. |
| **E** | AI and offline flows share design language (states, sync, recovery). |
| **F** | Usability, a11y, responsive and browser testing; pilot defect closure before production assessment. |

---

## 3. One coherent design system

Define and **implement** (not slides-only):

- Brand, colour semantics, typography, spacing, controls, tables, cards, charts, navigation, dialogs, notifications, icons, breakpoints, a11y.

**Starting point:** existing BOMI tokens (`packages/design-system`) and TechMaloo finish direction — **no unrelated rebrand**, **no new frontend framework**.

**Canonical spec:** `docs/architecture/BOMI-DESIGN-SYSTEM-SPEC-001.md`  
**Components:** `packages/ui` (reusable React primitives over `@bomi/design-system` tokens).

---

## 4. Registration and onboarding simplification

**Default journey (target):**

1. Name + email  
2. Password or approved auth method  
3. Email verification  
4. Create organisation or accept invitation  
5. Guided business setup inside BOMI  

**Do not** require government ID, document uploads, or unnecessary PII for ordinary accounts.

**Separate concerns:** account auth · email verification · org membership · business verification · roles · regulated/high-risk verification (only when documented).

**Investigation output:** `docs/architecture/BOMI-FRONTEND-AUDIT-AND-BACKLOG-001.md` §5 (UUID vs human selectors; operator JWT vs Supabase Auth).

Security: simpler UX must **not** weaken RLS, server authZ, or tenant boundaries.

---

## 5. Premium quality standards

Disciplined clarity over clutter: consistent type/spacing, meaningful dashboards, predictable navigation, strong tables/forms, minimal redundant entry, actionable errors, loading/empty/success states, responsive layouts, accessible contrast and keyboard use, cross-module consistency.

Avoid excessive gradients, decorative noise, and pointless animation.

---

## 6. Engineering constraints

- Reuse shared components; respect server auth; no security by hidden UI.  
- Preserve API contracts unless coordinated.  
- Real journey tests + responsive/a11y checks.  
- No D Sams hardcoding in reusable modules.  
- Coordinate auth/navigation/tenant changes with backend.

---

## 7. Delivery and acceptance evidence

At workstream milestones, provide a **consolidated frontend delivery report** including:

1. Screens and routes audited.  
2. Design-system decisions and implemented components.  
3. Before/after captures of representative screens (or structured visual diff notes when captures are not in repo).  
4. Registration and onboarding journey changes (schema/API/UI alignment).  
5. Accessibility and responsive verification summary.  
6. Known gaps and owner decisions required.

**Workstream B first artefact:** `docs/architecture/BOMI-FRONTEND-AUDIT-AND-BACKLOG-001.md` (audit + backlog, no prolonged approval gate).