# BOMI Storefront Commerce — SC-NOT H5b final hosted acceptance 001

**Recorded:** 2026-12-16 (UTC)  
**Status:** **OWNER-ACCEPTED — H5b HOSTED STAGING (MOCK-ONLY)**  
**Authority:** Owner authorization — H5b final hosted acceptance pass (verification + narrow remediation); **owner acceptance recorded 16 December 2026**

---

## 1. Deployment references (unchanged API; Vercel picks up nav fix)

| Surface | URL / ID |
|---------|-----------|
| Render API | https://bomi-gtxf.onrender.com — service `srv-dcbdslflk1mc73d6v2qg` |
| Vercel web | https://bomi-murex.vercel.app |
| Staging smoke tenant | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Staging smoke business | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab` |
| Staging smoke storefront | `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` (`staging-smoke-mxnoso8g`) |
| Staging operator (user account) | `11111111-1111-4111-8111-111111111111` (JWT `sub` `33333333-3333-4333-8333-333333333333`) |

| Git / deploy | Reference |
|--------------|-----------|
| Acceptance automation + nav | `8e476201ff23eda653f03473b784514349525fbc` (Vercel) |
| Effective-permissions commerce union | `2bbf18b3241f4e3beed141da99132743b9346512` — Render deploy `dep-dches5fb9u1s73ae3beg` **live** |
| Prior H5b | `ccba7b4`, `dc74828`, `bf8c1c4` |

Final orchestrator run: **12/12 PASS** (`hosted_sc_not_h5b_final_acceptance`) after `2bbf18b` live.

---

## 2. Commands executed

| Step | Command |
|------|---------|
| Durable operator grants | `SUPABASE_POOLER_SSL_NO_VERIFY=1 HOSTED_EXECUTION_APPROVED=1 pnpm db:grant-sc-not-staging-operator` |
| Grant verify | `SUPABASE_POOLER_SSL_NO_VERIFY=1 pnpm db:verify-sc-not-staging-grants` |
| Final acceptance orchestrator | `SUPABASE_POOLER_SSL_NO_VERIFY=1 HOSTED_EXECUTION_APPROVED=1 pnpm test:hosted-sc-not-h5b-acceptance` |
| Legacy staging script (regression) | `SUPABASE_POOLER_SSL_NO_VERIFY=1 pnpm test:hosted-sc-not-staging` (after durable grants; no temp grant insert) |
| Hosted Playwright (included in orchestrator) | `pnpm --filter @bomi/web exec playwright test -c playwright.hosted-sc-not.config.ts` |

Local pooler TLS: `SUPABASE_POOLER_SSL_NO_VERIFY=1` is **opt-in for operator laptops/CI only**. Final acceptance **probes strict verify first**; this run used strict verify successfully for admin and app pooler URLs.

---

## 3. Durable staging permission grants

**Script:** `scripts/database/grant-sc-not-staging-operator.mjs`

| Grant | Scope | Actor |
|-------|-------|--------|
| `commerce.notification.read` | `business` → smoke business UUID | Staging smoke operator only |
| `commerce.notification.operate` | same | same |

- Grants are **not** applied to all business roles or templates.
- Insert runs inside a transaction with `set_config('bomi.tenant_id', …, true)` so `bomi.organisation_scope_exists` validates business scope.
- Grants are **left in place** after verification (not temporary tenant-wide grants).

---

## 4. Final acceptance results (`hosted_sc_not_h5b_final_acceptance`)

**12/12 checks PASS** (orchestrator JSON event after Vercel deploy containing nav-access fix).

| Check | Result |
|-------|--------|
| Pooler TLS probe (admin + app) | PASS — certificate verification **on** (no bypass required this run) |
| Durable operator grants | PASS |
| Mock adapter static analysis | PASS — no external provider HTTP in adapters |
| Enqueue + worker mock send | PASS — status `sent` / mock outcome |
| List + filter + privacy | PASS — no raw recipient email in API JSON |
| Cross-tenant notification GET | PASS — `403` |
| Operator retry (synthetic `failed`) | PASS — `retry_scheduled` |
| Operator cancel (queued, pre-worker) | PASS — `cancelled` |
| Preference suppression at enqueue | PASS — `suppressed` |
| Hosted Vercel opt-out POST | PASS — `opted_out` |
| PWA Notifications workspace (Vercel) | PASS — Playwright via `/api/session` + `/storefront/:id/notifications`; mock banner visible; no worker/DB secrets in HTML |
| Synthetic cleanup | PASS — orders/customers/notifications/tokens from stamp only |

---

## 5. PWA operator workspace (hosted)

- **Session:** `POST /api/session` with minted HS256 operator JWT (same path as operator assurance form). Operator assurance **UI** remains hidden on Vercel (`NODE_ENV=production`, `BOMI_OPERATOR_LOGIN_ENABLED` not `true`) — intentional production posture.
- **Nav gate remediation:** `commerce.notification.read` added to `/storefront` module rule in `apps/web/src/lib/nav-access.ts`.
- **Effective permissions remediation:** `commerce_permission_grants` included in `effectivePermissionsForSessionActor` union (`list-effective-permission-grants.ts`) so the PWA receives commerce grants for module gating. **Requires Render + Vercel deploy** from follow-up commit including this change.

---

## 6. `SUPABASE_POOLER_SSL_NO_VERIFY` investigation

| Location | Behavior |
|----------|----------|
| `scripts/database/load-env-local.mjs` | `pgSslOption()` / `poolerPgClientOptions()` — bypass **only** when env `=1`; documented as local/CI opt-in |
| `scripts/hosted/hosted-sc-not-staging-verification.mjs` | **Remediated:** removed default `SUPABASE_POOLER_SSL_NO_VERIFY=1`; uses `poolerPgClientOptions()` |
| `scripts/hosted/hosted-sc-not-h5b-final-acceptance.mjs` | Strict probe first; opt-in bypass only when probe fails **and** env `=1` |
| Other hosted DB scripts | Various one-off scripts still honor opt-in env when set (unchanged; out of SC-NOT scope) |
| `apps/server/src/infrastructure/database/database-pool.ts` | `new Pool({ connectionString })` only — **no** `rejectUnauthorized: false` |
| Render `srv-dcbdslflk1mc73d6v2qg` env keys | **No** `SUPABASE_POOLER_SSL_NO_VERIFY`; `NOTIFICATION_*_PROVIDER=mock`; dedicated `DATABASE_URL_NOTIFICATION_WORKER` |

**Conclusion:** Certificate verification remains enabled for Render application and in-process notification worker. Pooler TLS bypass is limited to explicit local/CI runs against Supabase pooler from developer machines.

---

## 7. Mock-only enforcement

| Control | Evidence |
|---------|----------|
| Render env | `NOTIFICATION_EMAIL_PROVIDER=mock`, `NOTIFICATION_SMS_PROVIDER=mock` |
| Bootstrap | `createMockNotificationAdapters()` only |
| Acceptance worker `--once` | Local process using gitignored worker URL; outcomes `mock_accepted` / mock failure codes |
| Adapters source scan | No Resend/Twilio/SendGrid URLs in `notification-adapters.ts` |

No real messages sent; no provider activation.

---

## 8. Data hygiene

- Pre-existing staging rows **preserved**.
- Acceptance scripts delete only synthetic customers/orders/notifications/opt-out tokens created with run stamp `h5bf*` / `h5b*`.
- Durable notification permission grants **retained** for the staging smoke operator.

---

## 9. Remaining limitations (explicit)

| Item | Notes |
|------|--------|
| H6 | Real providers, domains, and production message policy — **not** in scope |
| Operator assurance login on Vercel | Hidden unless `BOMI_OPERATOR_LOGIN_ENABLED=true`; acceptance uses `/api/session` |
| `SC-DEF-001` | Unchanged (missing storefront HTTP semantics) |
| Production | Not touched |
| Local pooler scripts | May still require `SUPABASE_POOLER_SSL_NO_VERIFY=1` on some developer hosts when strict probe fails |

---

## 10. Owner acceptance

| Field | Value |
|-------|--------|
| Decision | **OWNER-ACCEPTED — H5b HOSTED STAGING (MOCK-ONLY)** |
| Date | 16 December 2026 |
| Scope accepted | Existing BOMI staging (Render + Vercel): mock-only notification delivery, worker, operator APIs/PWA path, public opt-out POST, durable smoke-operator grants, SSL posture per §6 |
| Out of scope | **H6**, real provider credentials, external messages, production changes, payment notifications |
| Configuration | **Preserve** current staging configuration and accepted implementation; do not reapply migrations or widen provider/message scope without separate approval |
| Exclusions | **`SC-DEF-001`** remains **open** and unchanged; **`DSams Oven & Table/`** and **`zList`** excluded from staging/commits/pushes unless separately authorized |

H5b acceptance does **not** authorize H6 or production notification activation.

---

## 11. References

- `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-HOSTED-INTEGRATION-001.md`
- `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md`
- `scripts/hosted/hosted-sc-not-h5b-final-acceptance.mjs`
- `scripts/database/grant-sc-not-staging-operator.mjs`