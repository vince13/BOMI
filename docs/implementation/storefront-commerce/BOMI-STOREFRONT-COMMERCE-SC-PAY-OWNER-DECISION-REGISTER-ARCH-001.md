# Owner decision register — SC-PAY architecture (final)

**Revision:** Final closure + sign-off pack index  
**Sign-off pack:** [OWNER-SIGNOFF-PACK-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-SIGNOFF-PACK-001.md)  
**Legend:** **ACCEPTED** = owner architecture direction (Dec 2026 review). **SIGN-OFF** = required before implementation of that row. **Deferred** = explicit later gate.

| ID | Topic | Status | Recommendation | Sign-off question |
|----|-------|--------|----------------|-------------------|
| **OD-ARCH-01** | Business-owned connections | **ACCEPTED** | Implement ADP-01–08 | — |
| **OD-ARCH-02** | Multiple providers per business | **ACCEPTED** | Yes | — |
| **OD-ARCH-03** | Multiple accounts per provider per business | **ACCEPTED** | Allow where necessary; one enablement per provider per storefront default | — |
| **OD-SETTLE-01** | Settlement to business merchant account | **ACCEPTED** | BOMI not fund holder | — |
| **OD-PAYSTACK-01** | WP7 platform keys transitional only | **ACCEPTED** | Synthetic staging connection; not production | — |
| **OD-CONN-01** | Webhook routing | **SIGN-OFF** | Common ingress + reference resolution; per-connection URL only if required (Moniepoint) | Approve routing design? |
| **OD-CRED-01** | `PAYMENT_CREDENTIAL_KEYS` on Render | **SIGN-OFF** | Mirror storefront key pattern | Approve key custody? |
| **OD-CRED-02** | Live keys in BOMI | Deferred | Approve before live pilot with rotation SLA | — |
| **OD-CRED-03** | Rotation grace window (default 24h) | **SIGN-OFF** | 24h dual webhook secret | Approve or set interval? |
| **OD-PAY-01** | Payment/fulfilment policy | **SIGN-OFF** | Final OD-PAY-01 proposal tables | Approve OD-PAY-01 doc? |
| **OD-EXCEPTION-01** | `commerce.payment.exception` | **SIGN-OFF** | Dedicated permission + audit | Approve? |
| **OD-COD-01** | COD default off | **SIGN-OFF** | Business master; storefront restrict-only | Approve? |
| **OD-INT-01** | Start SC-PAY-INT-01 | **SIGN-OFF** | Min: OD-PAY-01 + OD-CRED-01 + OD-CONN-01; recommend also OD-EXCEPTION-01, OD-COD-01, OD-CRED-03, OD-MONIE-02 | Authorize implementation (local/repo only)? |
| **OD-MONIE-01** | Moniepoint webhook contract | Deferred | Hold prod until official signature evidence | — |
| **OD-MONIE-02** | Moniepoint before Paystack for chosen pilots | **SIGN-OFF** | Per-business provider choice | Approve roadmap priority? |
| **OD-REFUND-01** | Refunds v1 | Deferred | Defer | — |
| **OD-CAP-01** | `online_payment` capability DB unlock | Deferred | After INT-01 | — |

**Removed / merged:** `OD-CONN-02` merged into **OD-ARCH-03**.

Record signatures in governance register when SIGN-OFF rows are approved.