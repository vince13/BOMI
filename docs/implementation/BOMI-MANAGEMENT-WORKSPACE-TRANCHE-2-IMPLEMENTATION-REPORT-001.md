# Management workspace — tranche 2 implementation report

**Date:** 19 December 2026  
**Design:** `BOMI-MANAGEMENT-WORKSPACE-SCOPE-DESIGN-001.md`  
**Git baseline:** post `01741e4` (tranche 1 management UX); tranche 2 committed separately.

## Summary

Tranche 2 closes the scoped-management backlog from tranche 1: **database uniqueness**, **scoped PATCH APIs**, **editable hub tables**, **tenant timezone display**, **audit scope payload + filter**, **onboarding scope guide parity**, and **login-link guidance** on the staff table.

## Delivered

### Database (`0051_tenant_display_timezone_workforce_unique.sql`)

- `tenants.display_time_zone` (default `Africa/Lagos`) and `display_time_zone_label` (default `Nigeria`).
- Partial unique indexes: active department/position names per scope; active team names per department.

**Apply locally:** run migration `0051` before using session timezone or expecting duplicate-name enforcement.

### API (`apps/server`)

| Area | Change |
|------|--------|
| Workforce PATCH | `teams/:id`, `positions/:id`, `employments/:id`, `assignments/:id` (existing `departments`, `members` extended) |
| Duplicate names | `23505` → `409 workforce_duplicate_name` on structure creates/updates |
| Audit | `recordWorkforceAudit` embeds `scopeType` / `scopeId` in payload for structure + employment updates |
| Session | `GET /api/v1/auth/session` returns `displayTimeZone` + `displayTimeZoneLabel` |

### Web (`apps/web`)

| Area | Change |
|------|--------|
| Management hub | `WorkforceEditableTable` for departments, teams, positions, staff, employments, assignments |
| Staff | Archive via `status`; link-login hint → **People & team** |
| Forms | `ApiForm` surfaces API 409 duplicate messages |
| Time | `TimeZoneProvider` from tenant session; `DataTable` uses tenant label |
| Evidence | Audit **Scope** column + filter by organisational place |
| Invite | `ScopeLevelGuideDetails` on invite scope fieldset |
| Proxy | BFF PATCH allowlist extended for new workforce resources |

### Tests

- `apps/web/src/lib/api-form-validation.test.ts` (Node test runner).

### Documentation

- `BOMI-MANAGEMENT-WORKSPACE-SCOPE-DESIGN-001.md` (scope principles + plain-language decisions).

## Plain-language behaviour (recap)

| Topic | Behaviour |
|-------|-----------|
| Staff “delete” | Use **archived** status; history preserved. |
| Login link | Still on **People & team**; hub explains and links there. |
| Edits | Only at scopes your grants allow; RLS unchanged. |
| Audit | One log per tenant; events tagged with scope; filter on Evidence. |
| Time | Shown in tenant timezone (default Nigeria). |

## Not in tranche 2 (intentional)

| Item | Reason |
|------|--------|
| Hard delete workforce rows | Conflicts with audit/history design |
| Reassign department/team on assignment via PATCH | Use **Replace assignment** flow |
| Parent department / departmentId on position in hub edit UI | API supports some fields; UI kept minimal |
| Per-user timezone preference | Tenant setting only for MVP |
| Hosted migration apply | Local migration file only; hosted per existing programme gates |
| Admin UI to edit tenant timezone | Defaults in DB; future settings screen |
| Playwright E2E for management edits | Unit tests only this tranche |

## Verification checklist

1. Apply `0051` on disposable DB; create duplicate department name at same scope → 409.
2. Management hub: edit department name; confirm audit row with scope on Evidence (with `audit.read`).
3. Confirm timestamps show `Nigeria` suffix when tenant defaults apply.
4. Invite person: open “What do the levels mean?” — selected level highlighted.
5. `node --test apps/web/src/lib/api-form-validation.test.ts` from repo root (with TS loader if required).

## Frontend quality programme

Update `BOMI-FRONTEND-QUALITY-PROGRAMME-CHECKPOINT-001.md` when recording the next checkpoint — management tranche 2 is **backend + management UX**, not a full page inventory pass.