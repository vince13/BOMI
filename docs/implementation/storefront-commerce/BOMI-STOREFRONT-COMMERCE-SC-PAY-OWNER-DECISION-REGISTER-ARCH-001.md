# Owner decision register — SC-PAY architecture

| ID | Decision | Options | Blocks |
|----|----------|---------|--------|
| **OD-ARCH-01** | Adopt ADP business-owned connections | Approve / revise | INT-01a, production Paystack |
| **OD-ARCH-02** | Multiple connections per provider per business | Allow / deny | Connection schema |
| **OD-CRED-01** | Master encryption key custody (Render env) | Approve PAYMENT_CREDENTIAL_KEYS | Secret storage |
| **OD-CRED-02** | Live merchant keys in BOMI | Approve with rotation SLA / deny | Live pilot |
| **OD-PAY-01** | Fulfilment vs payment method policy | See proposal doc | Fulfilment gates |
| **OD-CONN-01** | Webhook URL strategy | Single URL / per-connection | Dashboard setup |
| **OD-MONIE-01** | Moniepoint POS webhook contract acceptance | Proceed after docs / hold | SC-PAY-MONIEPOINT-CONN-01 |
| **OD-MONIE-02** | Moniepoint before Paystack for pilot businesses | Yes (D Sams class) / neutral | Roadmap phase 6 vs 5 |
| **OD-PAYSTACK-01** | WP7 platform sandbox as transitional only | Confirm / reject | WP7 interpretation |
| **OD-SETTLE-01** | Settlement always business merchant account | Confirm | Legal copy |
| **OD-REFUND-01** | Refunds in scope for v1 launch | Yes / defer | PAY-AUDIT-040 |
| **OD-COD-01** | Cash on delivery default for new storefronts | On / off / per business | OD-PAY-01 |
| **OD-EXCEPTION-01** | Break-glass payment exception permission | New perm / dual approval | OD-PAY-01 §5 |
| **OD-CAP-01** | Unlock `online_payment` DB capability | Approve migration relax `0030` CHECK | PAY-AUDIT-015 |
| **OD-INT-01** | Authorize SC-PAY-INT-01 implementation start | After OD-ARCH + OD-PAY-01 | Development |

Record approvals in governance register when owner signs.