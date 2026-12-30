# Disposable test evidence — Multi-Business Tranche 2

**Purpose:** Preserve failing-run and corrected-run evidence separately.  
**Not** full multi-business product acceptance — representative disposable HTTP/DB coverage only.

## Corrected run (local disposable)

| Field | Value |
|-------|--------|
| Command | `pnpm test:multi-business-tranche2` |
| Result | **18/18 passing** (2 suites) |
| Suites | `multi-business-tranche2-http-database.spec.ts`, `multi-business-tranche2-audit-database.spec.ts` |
| Database | Docker Postgres 16, schema bundle `core-api-http-disposable-schema.mjs` incl. 0092, 0093, 0068 |
| Hosted 0092/0093 | **Not applied** |
| Hosted deploy | **Not performed** |

### Scenarios A–M (HTTP)

| ID | Description | Result |
|----|-------------|--------|
| A/C | Operating contexts list; branch grant → Business B | Pass |
| A | Cross-business scope blocked with operating header | Pass |
| B | Cross-tenant + foreign operating business → 403 | Pass |
| D | Activation create + owner confirm | Pass |
| E | Group reporting denied without grant | Pass |
| F | Operating Business B filters stock lists | Pass |
| G | Sibling branch scope denied under Business A | Pass |
| H | Forged operating-business header → 403 | Pass |
| I | Suspended membership → 403 | Pass |
| J | Activation audit tenant + actor attribution | Pass |
| K | Group reporting with `shared.view_group_reporting` | Pass |
| L | Operating switch filters item insights | Pass |
| M | Model B provision + membership on new tenant | Pass |

### Audit function (database)

| Case | Result |
|------|--------|
| Owner-confirmed request + initiation grant | Pass |
| Idempotent second call | Pass |
| Actor without initiation grant | Denied |
| Unconfirmed request | Denied |
| Direct `audit_events` INSERT as `bomi_app` | Denied (REVOKE + trigger) |

## Initial failing run (preserved)

Captured during Tranche 2 disposable bring-up (December 2026). Do not overwrite.

| Stage | Symptom | Root cause | Fix |
|-------|---------|------------|-----|
| Seed | `permission is outside grant administration` on `access_permission_grants` | Catalogue permission insert without grant-admin path | `session_replication_role = replica` + `provisioned_by = 'provisioning'` |
| Seed | `could not determine data type of parameter $4` | SQL placeholder `$5` with four bind params | Corrected placeholder index |
| Scenario D | HTTP 503 on confirm | Direct `INSERT INTO audit_events` as `bomi_app` | `bomi.record_business_activation_audit()` SECURITY DEFINER |
| Expanded suite | JWT 403 / duplicate grants | Audit + HTTP specs shared user ids; duplicate initiate grant | Isolated audit tenant; `NOT EXISTS` grant inserts |
| Expanded suite | `permission denied for function record_business_activation_audit` | App client without `SET ROLE bomi_app` | Test helper sets `SET LOCAL ROLE bomi_app` |
| Scenarios F/L | 503 `column item.sku does not exist` | Disposable bundle missing `0068` | Added `0068_inventory_archive_and_sku.sql` to bundle |

## Classification

| Item | Status |
|------|--------|
| Disposable Scenarios A–M + audit cases | **Locally verified** |
| Module-wide WP04 enforcement | **Not proven** by this suite alone |
| Hosted staging | **Not authorised** |
| Production | **Not verified** |