# BOMI Storefront Commerce — focused staging regression and SC-PAY assessment report

**Recorded:** 2026-12-16T21:26:21Z (regression); assessment same date  
**Assignment:** Non-destructive staging regression (Part A) + SC-PAY engineering assessment (Part B)  
**Authority:** Assessment and regression only — **no SC-PAY implementation**, no provider activation, no hosted SQL  
**Git at regression:** `de2179a9dcc9d9e7eb1c5a320e41a5ce512113f2` (local runner); staging surfaces aligned with `origin/main` through SC-DEF-001 closure docs  

---

## 1. Focused staging regression results

**Command:**

```bash
SUPABASE_POOLER_SSL_NO_VERIFY=1 pnpm test:hosted-storefront-focused-regression
```

**Outcome:** **21/21 PASS**

| Section | Check | Result |
|---------|--------|--------|
| **Deploy / health** | Render `GET https://bomi-gtxf.onrender.com/health` | **200** |
| **Routing** | Unknown slug (Vercel) | **404** |
| | Malformed slug `!!bad!!` | **404** |
| | Valid `staging-smoke-mxnoso8g` | **200** |
| | Repeat fetch (refresh semantics) | **404** / **200** stable |
| **SC-INT (web)** | Store page HTML loads; no signing-secret markers | **PASS** |
| **SC-INT (public API)** | Signed Render catalogue/delivery/geography/media | **Skipped locally** — `STOREFRONT_TEMPLATE_*` not present in operator `.env.local`; Vercel SSR path still validates live storefront (200 + content markers). To enable API probes in CI, supply the same secrets Vercel uses (read-only). |
| **SC-ORD** | Unauthenticated `GET /api/v1/commerce/orders` | **401** |
| | Operator list `limit=3` (read-only) | **200**, array length 3 |
| **SC-NOT** | Templates | **16** |
| | Notification list (storefront scoped) | **200**, 5 rows returned |
| | Settings read | **200**, enabled on smoke storefront |
| | Wrong tenant isolation | **403** |
| | Worker login verify | **PASS** |
| | Notification grants verify | **PASS** |
| **Mock-only** | Render env snapshot | `NOTIFICATION_EMAIL_PROVIDER=mock`, `NOTIFICATION_SMS_PROVIDER=mock`; **no** Paystack/Flutterwave keys |
| **SC-PAY absence** | OpenAPI | Commerce payment routes **0**; only legacy finance paths (`/api/v1/operational/finance/payments`, `/api/v1/business-control/finance/payments`) |

**URLs:** Web `https://bomi-murex.vercel.app`; API `https://bomi-gtxf.onrender.com`; smoke slug `staging-smoke-mxnoso8g`; storefront id `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3`.

**Safety:** No order creation, no notification settings writes, no catalogue/customer mutations, no H5b orchestrator re-run.

Machine-readable log (local, not committed): `.local/hosted-storefront-focused-regression-latest.json`.

---

## 2. Failures, defects, and limitations discovered

| Item | Severity | Notes |
|------|----------|--------|
| None blocking | — | All executed checks passed |
| Public API probes skipped | **Limitation** | Local runner lacked `STOREFRONT_TEMPLATE_SLUG` / `KEY_PREFIX` / `SIGNING_SECRET`; does not indicate staging failure (Vercel uses configured secrets) |
| SC-INT retained gaps (pre-existing) | **Limitation** | Positive collection hosted test, delivery-disabled negative, timeout injection — still not in this regression scope |
| Hosted guest checkout + payment journey | **Open** | Still not verified end-to-end (no SC-PAY) |
| Opt-out invalid slug HTTP 200 | **Separate** | Out of SC-DEF-001; unchanged |

---

## 3. SC-PAY recommended architecture (summary)

Dedicated **commerce payment** tables and provider adapters (patterned on SC-NOT mocks), separate from IMPL-007 `finance_payments`:

- **Payment intents** linked to orders/quotes; amounts in **minor units** (NGN kobo).
- **Webhook ingress** on Render with signature verification and append-only provider events.
- **Order `payment_status`** updated only inside server transactions after verified events.
- **Storefront `online_payment` capability** + per-storefront encrypted settings.
- **Mock adapter** for local/staging default; Paystack sandbox as first live adapter.

Full detail: [`BOMI-STOREFRONT-COMMERCE-SC-PAY-ENGINEERING-ASSESSMENT-001.md`](BOMI-STOREFRONT-COMMERCE-SC-PAY-ENGINEERING-ASSESSMENT-001.md).

---

## 4. Provider comparison and recommendation

| | Paystack | Flutterwave |
|---|----------|-------------|
| Multi-tenant settlement | Subaccounts + dynamic split on initialize | Subaccounts + split ratios |
| NG methods | Card, transfer, USSD, etc. | Card, transfer, USSD, etc. |
| Webhooks | `charge.success` + HMAC signature | Charge events + signature (per docs) |
| MVP fit | **Recommended first** — clearer split model for per-business `business_id` | **Second adapter** — same abstraction |

**Recommendation:** Implement **Paystack sandbox** behind `PaymentProviderAdapter` first; add Flutterwave when owner selects (**OD-PAY-04**). No accounts or keys created in this assignment.

---

## 5. Proposed implementation work packages

| WP | Scope |
|----|--------|
| **SC-PAY-WP1** | Migration `0037+`, RLS, permissions, disposable matrix |
| **SC-PAY-WP2** | Mock adapter, intent APIs, storefront BFF checkout hook |
| **SC-PAY-WP3** | Paystack sandbox + webhook route + idempotency |
| **SC-PAY-WP4** | Operator settings + order payment detail UI |
| **SC-PAY-WP5** | Hosted staging verification script |
| **SC-PAY-WP6** | Light reconciliation cron for stuck intents |

Stop for **owner authorization** before starting WP1.

---

## 6. Security and operational risks (top)

- Webhook forgery and duplicate events (mitigate: HMAC + event-id uniqueness).  
- Client-side payment status tampering (mitigate: server-only transitions).  
- Marketplace chargeback liability (mitigate: merchant onboarding policy).  
- SC-NOT scope creep for payment emails (mitigate: separate owner gate **OD-PAY-03**).  
- Secret exposure on Vercel (mitigate: provider secrets only on Render).

---

## 7. Files changed and test evidence

| File | Change |
|------|--------|
| `scripts/hosted/hosted-storefront-focused-staging-regression.mjs` | **Added** — focused staging regression orchestrator |
| `package.json` | **Added** script `test:hosted-storefront-focused-regression` |
| `docs/implementation/storefront-commerce/BOMI-STOREFRONT-COMMERCE-SC-PAY-ENGINEERING-ASSESSMENT-001.md` | **Added** — full SC-PAY assessment |
| `docs/implementation/storefront-commerce/BOMI-STOREFRONT-COMMERCE-SC-PAY-REGRESSION-AND-ASSESSMENT-REPORT-001.md` | **Added** — this report |
| `docs/implementation/storefront-commerce/README.md` | **Updated** — index links |

**Evidence:** `pnpm test:hosted-storefront-focused-regression` → 21/21 PASS (2026-12-16).

---

## 8. Commit and push

| Item | Value |
|------|--------|
| Commit | `b878b6f37090a4934bef39ab44ef284865f82295` |
| Remote | `origin/main` — pushed 2026-12-16 |
| Message | Add focused staging regression and SC-PAY engineering assessment |

---

## 9. Exclusions confirmed

- `DSams Oven & Table/` — not staged, not modified  
- `zList` — not staged, not modified  
- No SC-PAY code, migrations, provider credentials, production changes, H6, or SC-ORD/SC-INT/SC-NOT behaviour changes  

---

**Next step:** Owner decision to authorise SC-PAY implementation (WP1 onward) and sandbox credential placement on Render.