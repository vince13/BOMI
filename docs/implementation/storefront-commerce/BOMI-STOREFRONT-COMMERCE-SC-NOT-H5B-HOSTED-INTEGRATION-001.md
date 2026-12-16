# BOMI Storefront Commerce — SC-NOT H5b hosted integration 001

**Recorded:** 2026-12-16 (UTC)  
**Status:** **H5b FULLY VERIFIED — READY FOR OWNER ACCEPTANCE (MOCK-ONLY)** — see `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md`  
**Authority:** Owner explicit authorization 16 December 2026

---

## 1. Git and deployment

| Item | Reference |
|------|-----------|
| **Primary commit** | `ccba7b43eb2decdfdb8608786718522972e506ef` — SC-NOT implementation + deployment integration |
| **Follow-up** | `dc74828` — hosted staging verification script fixes |
| **Branch** | `main` → `origin/main` |
| **Render service** | `BOMI` (`srv-dcbdslflk1mc73d6v2qg`) — **live** deploy `dep-dcheanbncjis739kbepg` (commit `bf8c1c4`; SC-NOT code from `ccba7b4`) |
| **Render URL** | https://bomi-gtxf.onrender.com |
| **Vercel** | https://bomi-murex.vercel.app (auto-deploy from `main`; storefront + opt-out routes **HTTP 200**) |

Unrelated working-tree edits (SC-INT governance docs, `zList`, `DSams Oven & Table/`, etc.) were **not** staged.

---

## 2. Worker role and credentials (no secret values)

| Check | Result |
|-------|--------|
| `bomi_notification_worker_login` created on staging | ✅ NOLOGIN attrs N/A — **LOGIN** role with **only** `bomi_notification_worker` membership |
| `pnpm db:verify-sc-not-worker-login` | ✅ PASS |
| Render env keys set (merge, not in Git) | `DATABASE_URL_NOTIFICATION_WORKER`, `NOTIFICATION_RECIPIENT_HASH_SECRET`, `BOMI_NOTIFICATION_WORKER`, `BOMI_NOTIFICATION_WORKER_MODE=in_process`, `NOTIFICATION_EMAIL_PROVIDER=mock`, `NOTIFICATION_SMS_PROVIDER=mock` |
| Worker DB connection | Dedicated pooler login; **no** `DATABASE_URL_APP` fallback in code |
| Recipient hash | Server-only env on Render (suppression + worker) |
| Local custody | `.local/sc-not-secrets/render-env-*.json` (gitignored, mode `0600`) — **owner vault backup required** |

`render.yaml` documents the new keys (`sync: false` for secrets; provider vars default `mock`).

Bootstrap accepts `BOMI_NOTIFICATION_WORKER=1` as alias for in-process mode (`BOMI_NOTIFICATION_WORKER_MODE=in_process`).

---

## 3. Mock-only technical enforcement

| Control | Evidence |
|---------|----------|
| Adapters | `createMockNotificationAdapters()` only in bootstrap + CLI — no HTTP provider clients in tree |
| Env | `NOTIFICATION_EMAIL_PROVIDER=mock`, `NOTIFICATION_SMS_PROVIDER=mock` on Render |
| Outcomes | Attempts record `mock_accepted` / mock failure codes only |
| Render logs | `worker.notification_result_recorded` with **no** external provider IDs beyond `mock-*` pattern |

---

## 4. Worker runtime evidence (Render)

Structured logs on staging API service:

- `worker.notification_started` — `poll_ms=5000`, `lease_seconds=120`, `batch_size=20`
- `worker.notification_result_recorded` — `status=sent` for synthetic notification during verification window

In-process worker runs on the **same** web service (authorized); no separate paid worker service.

---

## 5. Staging verification

**Command:** `SUPABASE_POOLER_SSL_NO_VERIFY=1 pnpm test:hosted-sc-not-staging`  
**Result:** **13/13 PASS** (`hosted_sc_not_verification`)

| # | Scenario | Result |
|---|----------|--------|
| 1 | Worker login + migration postflight | PASS |
| 2 | API `/health` + OpenAPI notification paths (9) | PASS |
| 3 | Operator templates (16) + settings enable | PASS |
| 4 | Order event → notification intent (app role + enqueue) | PASS |
| 5 | Worker processes → `sent` / `mock_accepted` | PASS |
| 6 | Idempotent duplicate enqueue rejected | PASS |
| 7 | Preference opt-out API | PASS |
| 8 | Privacy — no raw email in notification projection | PASS (`s***@example.test`) |
| 9 | Storefront regression `staging-smoke-mxnoso8g` | PASS 200 |
| 10 | Opt-out page | PASS 200 |

Synthetic customer/order/notification rows **deleted** in script `finally`; notification settings for test storefront may be toggled during runs.

**Superseded by final acceptance (16 Dec 2026):** `pnpm test:hosted-sc-not-h5b-acceptance` — durable business-scoped grants, full Vercel opt-out POST, hosted PWA Playwright, SSL investigation. Record: `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md`.

Local evidence retained: disposable **149/149**, Playwright **10/10**, component **3/3**.

---

## 6. Exclusions confirmed

No production DB/deploy; no real email/SMS; no provider keys; no SC-PAY; no 0035/0036 reapply; no D Sams/`zList` changes; no maintenance login.

---

## 7. Risks and follow-ups

| Item | Notes |
|------|--------|
| Operator notification grants on staging | **Durable** business-scoped grants for smoke operator via `pnpm db:grant-sc-not-staging-operator`; not template-wide |
| Secret rotation | Owner should copy Render secrets to vault; rotate worker password if any intermediary saw provisioning artefacts |
| H6 | Provider activation and real messages remain gated |
| SC-DEF-001 | Unchanged; opt-out/storefront HTTP semantics unaffected |

---

## 8. Next authorization

**H6** — provider selection, API keys, domain auth, real message policy, and production rollout (separate from H5b).

---

## 9. References

- H5 schema: `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md`
- Owner acceptance H1–H4: `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md`