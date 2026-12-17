# Owner decision register — SC-PAY architecture (final)

**Revision:** Post owner approval (17 December 2026)  
**Approval record:** [OWNER-APPROVAL-RECORD-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-APPROVAL-RECORD-001.md)  
**Sign-off pack:** [OWNER-SIGNOFF-PACK-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-SIGNOFF-PACK-001.md)  

**Legend:** **ACCEPTED** = architecture direction. **APPROVED** = owner signed. **APPROVED (staging)** = qualified. **Deferred** = later gate.

| ID | Topic | Status | Notes |
|----|-------|--------|-------|
| **OD-ARCH-01** | Business-owned connections | **ACCEPTED** | Dec 2026 architecture review |
| **OD-ARCH-02** | Multiple providers per business | **ACCEPTED** | |
| **OD-ARCH-03** | Multiple accounts per provider | **ACCEPTED** | |
| **OD-SETTLE-01** | Business merchant settlement | **ACCEPTED** | |
| **OD-PAYSTACK-01** | WP7 platform keys transitional | **ACCEPTED** | |
| **OD-PAY-01** | Payment/fulfilment policy | **APPROVED** | POS: no auto-paid without verify or audited operator confirm |
| **OD-CRED-01** | `PAYMENT_CREDENTIAL_KEYS` | **APPROVED (staging)** | Production: OD-CRED-02 isolation + recovery + rotation |
| **OD-CRED-03** | 24h webhook secret grace | **APPROVED** | Auto-invalidate after grace |
| **OD-CONN-01** | Webhook routing | **APPROVED** | Revoked: review/reconcile path for in-flight |
| **OD-EXCEPTION-01** | `commerce.payment.exception` | **APPROVED** | Distinct from operate |
| **OD-COD-01** | COD business off / storefront restrict | **APPROVED** | |
| **OD-MONIE-02** | Moniepoint-first pilot path | **APPROVED** | Not unverified webhooks / not prod pay |
| **OD-INT-01** | Begin SC-PAY-INT-01 | **APPROVED** | Repo/local/disposable only; see approval record exclusions |
| **OD-CRED-02** | Live keys + production custody | **Deferred** | Before live pilot |
| **OD-MONIE-01** | Moniepoint webhook contract | **Deferred** | Before prod Moniepoint webhooks |
| **OD-REFUND-01** | Refunds v1 | **Deferred** | |
| **OD-CAP-01** | `online_payment` capability unlock | **Deferred** | After INT-01 |

**Merged:** OD-CONN-02 → OD-ARCH-03.

## INT-01 boundary (restated)

Approved: code, migration files, mock connections, tests, docs.  
**Not approved:** hosted apply, deploy, env, credentials, APIs, webhooks, transactions, WP7 execution.