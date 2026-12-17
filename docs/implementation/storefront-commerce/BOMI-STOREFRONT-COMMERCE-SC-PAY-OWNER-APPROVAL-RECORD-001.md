# SC-PAY owner approval record 001

**Recorded:** 17 December 2026  
**Register baseline commit:** `2cd0c2ed673cd0f85c6cfcbcf8390b0441b9764a`  
**Canonical register:** [OWNER-DECISION-REGISTER-ARCH-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-DECISION-REGISTER-ARCH-001.md)

## Approvals (owner conversation)

| ID | Status | Qualifications |
|----|--------|----------------|
| **OD-PAY-01** | **APPROVED** | Full policy in `BOMI-STOREFRONT-COMMERCE-SC-PAY-OD-PAY-01-PROPOSAL-001.md`. **POS:** must not auto-mark paid without authoritative verification **or** authorized, evidenced operator confirmation. |
| **OD-CRED-01** | **APPROVED FOR STAGING** | Render `PAYMENT_CREDENTIAL_KEYS` for encrypted connection secrets on **staging**. **Production** requires separate staging/production key isolation, documented recovery, controlled rotation (**OD-CRED-02** gate). |
| **OD-CRED-03** | **APPROVED** | 24-hour webhook signing-secret rotation grace; previous secrets **automatically invalid** after grace. |
| **OD-CONN-01** | **APPROVED** | Reference-based resolution; fail-closed on unknown/ambiguous reference and invalid signature. **Revoked connections:** safe reconciliation/review path for in-flight payments (no silent loss of traceability). |
| **OD-EXCEPTION-01** | **APPROVED** | `commerce.payment.exception` distinct from `commerce.payment.operate`; mandatory audit. |
| **OD-COD-01** | **APPROVED** | Business COD default OFF; storefront restrict-only. |
| **OD-MONIE-02** | **APPROVED** | Moniepoint-first for businesses that select Moniepoint. **Does not** authorize unverified Moniepoint webhooks or production payment activity. |
| **OD-INT-01** | **APPROVED** | Local/disposable SC-PAY-INT-01: application code, migration **files**, mock connections, tests, documentation. |

## OD-INT-01 does NOT authorize

- Hosted SQL or migration **application**
- Render or Vercel deployment or environment changes
- Provider credential installation or use
- Paystack or Moniepoint API calls
- Webhook registration
- Real or synthetic provider transactions
- Refunds or transfers
- WP7 Gate A–C execution

Separate explicit authorization required for each.

## Implementation obligations (from owner)

1. Document **credential recovery** procedures (master key loss / re-wrap).
2. **Revoked connections:** preserve traceability of in-flight payments (review/reconcile path per OD-CONN-01).

## Previously accepted (unchanged)

OD-ARCH-01/02/03, OD-SETTLE-01, OD-PAYSTACK-01.

## Deferred

OD-CRED-02 (production keys), OD-MONIE-01 (Moniepoint contract), OD-REFUND-01, OD-CAP-01.

## WP7

Remains paused at **Gate A** — not modified by this approval.