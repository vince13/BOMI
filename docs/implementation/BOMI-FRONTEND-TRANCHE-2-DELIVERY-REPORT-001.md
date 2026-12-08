# BOMI — Frontend Implementation Tranche 2 Delivery Report 001

**Date:** 8 December 2026 (updated after visual verification pass).  
**Git:** Local only — **`origin/main` = `db0643f`**. UX + Workstream B **not pushed**.

---

## 1. Screenshots captured (actual PNGs)

**Location:** `docs/implementation/frontend-screenshots/tranche-2/`

| File | View |
| ---- | ---- |
| `login-desktop.png` | Operator sign-in |
| `register-desktop.png` | Registration contract UI |
| `dashboard-desktop.png` / `dashboard-mobile.png` | Home + quick links |
| `management-desktop.png` / `management-mobile.png` | Staff workspace |
| `workflow-desktop.png` / `workflow-mobile.png` | Workflow |
| `procurement-desktop.png` / `procurement-mobile.png` | Procurement |
| `inventory-desktop.png` | Inventory |
| `food-and-beverage-desktop.png` | F&B |
| `finance-desktop.png` | Finance |
| `onboarding-desktop.png` | Onboarding list |

**Missing:** `onboarding-review-desktop.png` — automated discovery did not enqueue review in first pass; follow-up capture hit session timeout (API/web stack). Re-run: `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web screenshots` with servers up.

**Capture procedure:** `PLAYWRIGHT_CHROME=1` (macOS — Playwright Chromium unsupported on mac13; system Chrome used). API requires pooler reachability (`NODE_TLS_REJECT_UNAUTHORIZED=0` for local dev against Supabase pooler SSL) and **fresh** HS256 JWT (`mint-operator-hs256-jwt.mjs` or `.local/browser-test-creds.json`).

---

## 2. Visual quality assessment vs `BOMI-DESIGN-SYSTEM-SPEC-001.md`

| Criterion | Assessment |
| --------- | ----------- |
| **Clarity / hierarchy** | **Pass** — PageHeader, sidebar groups, metric cards, tables read clearly on desktop. |
| **Trust** | **Pass** — “Unavailable” for permission_denied on audit; no fake zeros on denied data. |
| **Consistency** | **Partial** — AppFrame consistent; **defect:** active sidebar item sometimes rendered as ink block with **illegible label** on several captures (fixed post-capture: explicit `#f4f1ea` active text). |
| **Density / mobile** | **Pass** — Menu drawer, stacked cards, quick links wrap; workflow/management usable at iPhone 13 width. |
| **Typography / brand** | **Pass** — Display serif titles, UI sans body, copper accent on workspace label. |
| **Forms** | **Partial** — Entity pickers not visible in screenshots (seed actor lacks `finance.post` / procurement permissions); login/register match spec intent. |
| **Accessibility** | **Partial** — tables searchable; full WCAG audit not run. |

**Defects observed in PNGs (pre-fix where noted):**

1. Sidebar active state contrast (**fixed** in `AppFrameClient.tsx` after capture).
2. Header shows truncated tenant UUID (`Tenant aaaaaaaa…`) — acceptable interim (UX-002).
3. Onboarding list showed raw session UUIDs in table/links (**fixed** — session summary + owner labels).
4. Workflow permission footnote exposed actor UUID (**fixed** — plain language).
5. Seed tenant has sparse data — empty tables are correct, not UX bugs.

---

## 3. Functional scope this tranche

| Area | Change |
| ---- | ------ |
| BL-09 | Entity pickers: procurement, inventory, F&B, onboarding review, finance journal/invoice, assets journal/evidence |
| Evidence | Optional fields use **evidence metadata picker** (not UUID typing); upload bytes still blocked on R2 HTTP |
| Tables | Finance + workflow + onboarding use `display-rows` label enrichment |
| Dashboard | Quick links |
| Login path | `BOMI-LOGIN-CUSTOMER-AUTH-PATH-001.md` — customer vs operator split |

**Registration / Auth:** unchanged — API 503 until flag + Supabase staging approved.

---

## 4. Tests

| Command | Result |
| ------- | ------ |
| `pnpm --filter @bomi/web build` | **PASS** |
| `tests/frontend/column-labels.spec.ts` | **PASS** |
| `tests/frontend/display-rows.spec.ts` | **PASS** |
| Playwright screenshot script | **PASS** (14 PNGs) |
| Tenant isolation / hosted matrix | **Not re-run** |

---

## 5. UX backlog

| ID | Status |
| -- | ------ |
| UX-001 | Partial — register UI |
| UX-002 | Partial — operator login; customer path documented |
| UX-003 | **Largely mitigated** — ops + finance + evidence pickers |
| UX-005, UX-009, UX-010 | Open |
| BL-09 | **Complete** for targeted workspaces |
| BL-03–04 | Blocked on Supabase Auth |

---

## 6. Push gate

Do **not** push until owner reviews PNGs + this report. Optional: re-capture after sidebar/onboarding fixes for updated evidence.