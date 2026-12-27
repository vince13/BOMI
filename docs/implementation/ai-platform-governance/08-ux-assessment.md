# UX assessment, information architecture and rationale

## 1. Assessment before designing

The existing `/intelligence` page (accepted baseline) already used BOMI's visual language: `WorkspacePageIntro`, a stacked card layout, card sections with `aria-labelledby`, contextual inline forms toggled from a top-right action, `View only`/`Read-only` badges, semantic form fields with hint text and inline errors, token-driven colours/radii/shadows, and responsive grids/tables. The provider infrastructure section (`ProviderInfrastructureWorkspace`) was already appended after the legacy recorded-analyses cards.

Problems for the new phase if left as-is:

- governance capabilities (provider check, default model, usage budgets, schedules, workflow handoff) had no home in the existing page or module pages;
- a business owner would need to jump between pages or read technical concepts (UUIDs, endpoints, raw error codes) to configure limits and schedules;
- restricted employees needed to see that governance data exists at their level without seeing action affordances they cannot use;
- five modules needed a consistent, low-noise entry point into the same shared intelligence page, not duplicated AI workspaces.

The design therefore keeps the existing shell and design tokens, adds one shared governance section on `/intelligence`, and adds a compact module entry panel.

## 2. Information architecture

`/intelligence` remains one page for all intelligence work, in this order:

1. **Page intro** — "Management intelligence" / **Intelligence**, with the existing explanation that nothing on the page changes journals, stock, tasks or evidence.
2. **Legacy recorded intelligence cards** (unchanged baseline): Recorded analyses, Model labels, Prompt versions, Configuration proposals.
3. **Executable AI infrastructure and task runs** divider card explaining the separation from model labels and the advisory/worker boundary.
4. **Provider connections** (baseline creation/revolve/revoke).
5. **Provider connection checks** (new): safe synthetic connectivity history and contextual check form.
6. **Executable models** (baseline creation/list).
7. **Default model per node** (new): optional node-level preselection history/form.
8. **Analysis tasks** (existing task-run card enhanced): queue form (now supports deep-linked task/scope and preselected default model), run history, on-demand output/detail, cancel, review, and expanded human-approved workflow handoff.
9. **Token usage and cost** (existing usage table, now also fed by permission-enabled usage path): read-only aggregate table.
10. **Usage budgets** (new): create/edit/archive monthly limits with progress bars and mode labels.
11. **Analysis schedules** (new): create/list/pause/resume/queue-now.

On module pages, the entry panel sits near the top (after the page header/top summary and before long data tables/sections) so users can discover the shared task without scrolling through operational data. It is one compact card with a single secondary button.

### Progressive disclosure

- Actions open a contextual form directly below the relevant card heading, with `aria-expanded`, `aria-controls`, and one form open at a time for the legacy cards; governance forms are card-local and close on success.
- Task run output, citations, workflow handoff and provider/request details are loaded on demand when the run is expanded; the list shows summarised status, tokens and cost without flooding the page.
- Workflow handoff and review forms appear only when relevant to the run state/permissions.
- Empty, permission-denied, and server-error states are distinct (e.g. "You cannot view these records at your current levels…" vs an alert with safe error guidance; lists never display fake zero rows when access is denied).
- Forms use human-readable pickers (node names, model display name + key + connection, task title), never UUID text inputs.

## 3. Permission-filtered UX

### Server loader and data minimisation

`loadAiWorkspace` (`apps/web/src/lib/ai-workspace.server.ts`) computes allowed nodes from permissions and only requests governance endpoints when the actor has a relevant permission anywhere (`ai.view_usage`, `ai.manage_budgets`, `ai.manage_schedules`, `ai.test_providers`, `ai.manage_providers`, etc.). Skipped requests return a permission-denied result rather than triggering unauthorized calls. Server components use `can`/`canAny`; client components use the client-safe `holdsPermission` helper from `ai-governance.ts` (exact node `scope_type` + `scope_id` match).

`/intelligence` remains visible in navigation when any of the 11 AI permissions is granted (the five new permissions added to `MODULE_ACCESS` in `nav-access.ts`).

### Actions by role (verified in browser)

| Area | Business owner / AI administrator (fixture: all permissions incl. module reads and `workflow.submit`) | Restricted employee (fixture: `ai.read` + `finance.read`) |
| --- | --- | --- |
| Provider checks | History visible; **Check connection** button and form; succeeds and appends row. | History visible; **View only**; no button/form. |
| Default models | List visible; **Set default** form; updates preselection. | List visible; **View only**; no form. |
| Usage budgets | List with progress/amounts; create, edit, archive; duplicate active budget error handled. | List visible read-only; **View only**; no create/edit/archive. |
| Schedules | Create schedule; pause/resume; queue run now. | List visible read-only; **View only**; no create/toggle/run controls. |
| Analysis task runs | Queue task; view output/detail; cancel; review; send accepted recommendation to Workflow when `ai.submit_workflow`. | Can view task runs permitted by `ai.read`; no queue/cancel/review controls; expanding a succeeded run shows handoff area but no send button and an explanatory permissions sentence. |
| Module entry panels | Visible on pages with matching module read + AI entry permission; link opens `/intelligence` with task and node preselected. | Visible on `/finance` only (has `finance.read` + `ai.read`) as **View intelligence**; hidden on `/inventory` and `/orders` (no module read there). |

Hide/disable in the UI is convenience and clarity only. Every action is independently denied by controller and SQL permission checks if attempted directly; see `03-permissions-and-review-governance.md` and `09-migration-security-and-rls.md`.

## 4. Plain language and error handling

- New cards avoid raw UUIDs, ciphertext, provider adapter jargon and stack traces. Provider labels are human names (OpenRouter, Groq, Private / proprietary endpoint); values like `model_key` appear only as secondary context.
- Provider check description explains exactly what it does: verifies a business-owned connection/model can answer a tiny non-business request, never stores provider output, never exposes credentials, never runs a business analysis.
- Test error codes map to plain explanations in `ai-governance.ts` (`providerTestErrorLabel`, e.g. auth failure suggests rotating the API key; rate limit suggests retry later; endpoint/private-network codes explain endpoint policy).
- Governance error mapping displays helpful server messages for budget/schedule/handoff conflicts (`ai_usage_budget_reached`, `ai_budget_exists`, `ai_finding_already_submitted`, `ai_schedule_slot_already_queued`), and falls back to plain-language `friendlyInfrastructureError` for auth/session/permission/key-configuration/idempotency/validation/5xx states.
- Advisory language is explicit on every new surface: "Findings are advice only", "requires human review", "no operational record has changed", "Worker must be enabled by an operator", "Read-only" / "View only".

## 5. Accessibility and visual consistency

- New sections use semantic `<section aria-labelledby>`, headings in order, `<dl>` for metadata, lists for repeating items, and native `<button>`, `<select>`, `<input>`, `<label>` associations.
- Toggle buttons expose `aria-expanded` and `aria-controls`; inline forms have `aria-label` and labelled fields with hint/error ids (`aria-describedby`); server errors use `role="alert"`; success uses `role="status"`; loading/busy buttons disable and show "Saving…"/"Sending…"/"Queueing…".
- Focus rings use existing `bomi-focus-ring`; tap targets/buttons use existing `.bomi-btn-secondary` sizing; reusable `bomi-input`, `--bomi-*` colour/radius/shadow variables preserve visual consistency.
- Long lists use cards on narrow widths; the usage table is horizontally scrollable on small screens; the layout stacks cards in a single column on mobile and uses responsive grids for metadata (`sm:grid-cols-4`, `sm:flex-row`).
- Empty states explain why there is no data and what creates data, instead of a blank region.

## 6. Responsive evidence

The browser E2E governance scenarios capture full-page screenshots for **both** the business owner (populated state after check/default/budget/schedule/handoff operations) and the restricted employee (read-only governance state) at all required widths:

| Width label | Viewport (px) | Owner file | Restricted employee file |
| --- | --- | --- | --- |
| Desktop 1440 | 1440 × 1000 | `docs/implementation/frontend-screenshots/ai-platform-governance/owner-intelligence-desktop-1440.png` | `docs/implementation/frontend-screenshots/ai-platform-governance/restricted-employee-intelligence-desktop-1440.png` |
| Laptop 1024 | 1024 × 900 | `.../owner-intelligence-laptop-1024.png` | `.../restricted-employee-intelligence-laptop-1024.png` |
| Tablet 768 | 768 × 1024 | `.../owner-intelligence-tablet-768.png` | `.../restricted-employee-intelligence-tablet-768.png` |
| Mobile 390 | 390 × 844 | `.../owner-intelligence-mobile-390.png` | `.../restricted-employee-intelligence-mobile-390.png` |
| Mobile 360 | 360 × 800 | `.../owner-intelligence-mobile-360.png` | `.../restricted-employee-intelligence-mobile-360.png` |

All ten files are committed under `docs/implementation/frontend-screenshots/ai-platform-governance/` and were also generated locally under `.local/evidence/intelligence-platform-2026-12-27/` (gitignored). Owner desktop-1440 and mobile-390 screenshots were visually spot-checked during implementation for hierarchy, wrap/clipping and readable governance controls; the passing browser suite verifies the interactive flows and captures the remaining widths/roles. No browser console/page errors appeared in the tested flows.

## 7. UX rationale and limits

- **Why append governance below existing cards rather than a new tab?** It preserves the accepted baseline page and its tests, keeps one scrolling workspace matching the existing application pattern, and avoids introducing a second navigation system. Deep links from modules jump directly to the analysis-tasks card (`#analysis-tasks`), and task runs open with the relevant task/scope preselected.
- **Why inline forms?** The existing design uses contextual forms that open from card actions. Reusing that pattern keeps context visible (e.g. the budget being edited) and avoids modal focus/stacking issues on mobile.
- **Why show read-only governance data to restricted employees?** It makes limits, schedules and checks transparent at their node without enabling mutation; policy RLS and API/SQL permissions ensure no extra rows or actions are reachable.
- **Why not add a custom dashboard chart?** The requested phase prioritized clarity, auditability and minimal UI. The usage table and per-budget progress/warning styling are enough to understand spend without adding a chart library or new infrastructure.
- **First-phase limits.** `/intelligence` is a long single page; there is no global search/filter across all governance cards, no pagination beyond API limits (100 provider tests, 200 schedules, task-runs default list limit), and no schedule edit/notification UI. Those are candidates for a later UX pass once production usage patterns are known.
