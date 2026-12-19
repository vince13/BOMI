# Management — People roster workforce focus (phase 2)

**Date:** 19 December 2026  
**Status:** **PLANNED** — not implemented; phase 1 shipped for UAT first  
**Related design:** `BOMI-MANAGEMENT-WORKSPACE-SCOPE-DESIGN-001.md`  
**Phase 1 baseline (shipped):** commit `0ef9204` on `origin/main` — active-only pickers, read-only People roster, collapsible **Where to change**, Management section anchors, `?return=` banner  
**Code touchpoints (phase 1):** `StaffLinkageTable.tsx`, `management-workforce-links.ts`, `WorkforceEditableTable` (`anchorId`), Management / Access / People routes

---

## Problem

Phase 1 links answer **which workspace owns a kind of change** (staff status, assignments, access, link login). The actor still **finds the person** in a paginated Management table. That is acceptable for small rosters but becomes friction when:

- Staff or assignment tables exceed one page (`PAGE_SIZE` 10 in editable tables).
- Several people share similar names or the actor forgets which section they landed in.
- The actor expected “click row → edit this person” but only received “go to the right neighbourhood.”

Phase 2 adds **row-aware focus** on the destination page without making the People roster editable.

---

## Principles (unchanged from phase 1)

1. **People `/management/people` remains read-only** for workforce mutations; Management and Access stay authoritative.
2. **No open redirects** — reuse `sanitizeManagementReturnPath` for `return` (same rules as phase 1).
3. **Honest UX** — focus prefill/search is not a guarantee of a unique row; multiple assignments per member remain possible.
4. **Permission parity** — focus links are only offered when phase 1 would already show the corresponding **Where to change** entry.

---

## URL contract (proposed)

Base pattern:

```text
/management?return=<encoded-path>&focus=<kind>&focusId=<uuid>#<anchor>
/management/access?return=<encoded-path>&focus=<kind>&focusId=<uuid>
```

| Query param | Required | Values | Purpose |
|-------------|----------|--------|---------|
| `return` | Recommended | Same-app path (e.g. `/management/people`) | **Return to where you were** banner (phase 1) |
| `focus` | Yes (phase 2) | `member` \| `user` (Access only in later slices) | What `focusId` refers to |
| `focusId` | Yes (phase 2) | UUID | Workforce member id or user account id |

| Hash anchor | Element id (phase 1) | Use when changing |
|-------------|----------------------|-------------------|
| `#workforce-members` | `workforce-members` | Staff status / legal name |
| `#workforce-assignments` | `workforce-assignments` | Position & assignment scope |
| `#workforce-assignment-replace` | `workforce-assignment-replace` | Move assignment card |

**Examples**

```text
/management?return=%2Fmanagement%2Fpeople&focus=member&focusId=<member-uuid>#workforce-members
/management?return=%2Fmanagement%2Fpeople&focus=member&focusId=<member-uuid>#workforce-assignments
/management/access?return=%2Fmanagement%2Fpeople&focus=user&focusId=<user-uuid>
```

**Sanitisation**

- Reject unknown `focus` values (ignore phase 2 behaviour; phase 1 scroll-only if hash present).
- `focusId` must be a UUID string; invalid → ignore focus, keep scroll/hash only.
- Do not accept external URLs in `return` (existing helper).

**URL lifecycle (product decision at implementation)**

- **Option A — keep params after apply:** shareable/bookmarkable; refresh re-applies focus.
- **Option B — `replaceState` after apply:** cleaner URL; refresh does not re-prefill. Default recommendation: **B** for `focus`/`focusId` only; keep `return`.

---

## Behaviour by destination

### Management — Staff (`#workforce-members`)

- Resolve `focus=member` + `focusId` → read `legal_name` from already-loaded list (or optional lightweight name map passed from server).
- Set `WorkforceEditableTable` **initial search** to that name (or id slice fallback).
- Ensure **Active** tab (not Archive) unless product explicitly links archived staff from a future archived roster view.

### Management — Work assignments (`#workforce-assignments`)

- Same member id → prefill search using **staff label** on assignment rows (`staff_label` enrichment already on Management page).
- If multiple rows match, show all; do not auto-pick one assignment.
- Optional 2b: jump pagination to the page containing the first match.

### Management — Move assignment (`#workforce-assignment-replace`)

- Phase 2a: scroll only (phase 1 behaviour); optional 2c: pre-select assignment in dropdown when `focusId` maps to exactly one **active** assignment.

### Access (`/management/access`)

- Deferred to **2c** — grants tables are not keyed the same way as member id; `focus=user` requires linked `user_account_id` on the member.
- If member has no login, phase 2 must not emit Access focus links (already true for role edits in practice).

### People — link login

- No phase 2 change; hash `#link-login` on same page (phase 1).

---

## Implementation slices (2a → 2d)

| Slice | Scope | Outcome |
|-------|--------|---------|
| **2a** | `focus=member`, members + assignments tables only | Hash scroll + **initialSearchQuery** on `WorkforceEditableTable`; People links append query params |
| **2b** | Pagination | When prefill filters to N&lt;page size but match is on page &gt;1, set page index to first match |
| **2c** | Access + replace card | `focus=user` prefill on grants search (if exists); optional single-match assignment pre-select on replace form |
| **2d** | Auto-open edit | Only if explicitly requested — highlight row or open edit panel on single unambiguous match (higher risk on load) |

Recommended **first PR:** 2a only.

### Suggested web changes (2a)

1. **`management-workforce-links.ts`** — `withWorkforceFocus(href, { focus, focusId, returnPath })`.
2. **`StaffLinkageTable`** — append focus params to Management links (same `focusId` as row `id`).
3. **`ManagementFocusCoordinator`** (client) — read `searchParams`, map hash → which table receives props.
4. **`WorkforceEditableTable`** — optional `initialSearchQuery?: string`; apply once on mount; optional `highlightRowId?: string` (visual only, 2b/2d).
5. **Tests** — unit test for link builder + one Playwright or component test that search prefills from query (optional).

No API, migration, or RLS changes required for 2a.

---

## Non-goals

- Inline editing on People roster.
- Replacing linked logins or changing email from People.
- Cross-tenant focus or leaking ids across tenants (RLS still authoritative; empty table + message if no visible row).
- Replacing phase 1 collapsible **Where to change** UI.

---

## Acceptance criteria (when implemented)

1. From People, **Status** link opens Management Staff with search prefilled so the member is visible without manual search (single-page roster).
2. **Position & scope** link opens Work assignments with search prefilled on staff label; multiple assignments stay visible if present.
3. `return` banner still works; actor can return to People after edit.
4. Invalid or forbidden `focusId` does not error; user sees section scrolled with no misleading “focused” claim.
5. Archived members are not focus targets from active roster links (phase 1 active-only directory).

---

## When to schedule

**Implement phase 2 after phase 1 UAT** when either:

- Operators report “right section, wrong row” on hosted staging/production, or
- Active staff or assignment counts routinely exceed one table page.

Otherwise keep this doc as the contract and defer engineering.

---

## Traceability

| Item | Location |
|------|----------|
| Phase 1 anchors | `MANAGEMENT_WORKFORCE_ANCHORS` in `apps/web/src/lib/management-workforce-links.ts` |
| Return sanitisation | `sanitizeManagementReturnPath` (same file) |
| People link UI | `apps/web/src/components/management/StaffLinkageTable.tsx` |
| Editable tables | `apps/web/src/components/management/WorkforceEditableTable.tsx` |

Update this document’s **Status** and **Git baseline** line when phase 2 ships.