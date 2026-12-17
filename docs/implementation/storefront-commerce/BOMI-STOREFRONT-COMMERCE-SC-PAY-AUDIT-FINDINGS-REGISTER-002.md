# PAY-AUDIT findings register 002

**Supersedes:** Register 001 (chat audit, Paystack-first priorities)  
**Architecture mandate:** Business-owned multi-provider model

Severity: **P0** safety | **P1** launch | **P2** improve | **P3** later

## Revised legacy findings

| ID | Sev | Title | Evidence | Revised resolution | Deps | Cx | Migration |
|----|-----|-------|----------|-------------------|------|----|-----------|
| PAY-AUDIT-002 | **P0** | Fulfilment without payment | `orders.ts` `updateOrderStatus` | OD-PAY-01 gates in app + optional DB helper | OD-PAY-01 approve | High | Maybe trigger |
| PAY-AUDIT-003 | **P1** | Order not `pending` on intent | `007` create intent | Set pending when method online_prepaid | OD-PAY-01 | Med | SQL |
| PAY-AUDIT-010 | **P1** | Customer payment journey | `StorefrontExperience.tsx` | Provider-neutral checkout shell + BFF intents | INT-01 | High | No |
| PAY-AUDIT-011 | **P1** | Return/pending UX | No routes | Poll intent; provider-neutral states | 010 | High | No |
| PAY-AUDIT-012 | **P1** | Operator payment UI | No Payments tab | Connections + enablements UI | Conn infra | Med | No |
| PAY-AUDIT-013 | **P1** | Credential status | `payment-credentials.ts` | Per-connection status API | Credentials | Low | No |
| PAY-AUDIT-014 | **P1** | Reconcile HTTP | `payment-verification.ts` unused | `operate` reconcile endpoint | OD-PAY-01 | Med | No |
| PAY-AUDIT-015 | **P2** | `online_payment` capability locked | `0030`, `storefronts.ts` | Align capability with settings post OD | Owner | Low | SQL |
| PAY-AUDIT-016 | **P1** | Single-slug storefront | `storefront-public.server.ts` | Multi-slug credentials map | Infra | High | No |
| PAY-AUDIT-017 | **P2** | Storefront API credentials UI | API only | Operator credentials page | — | Med | No |
| PAY-AUDIT-018 | **P2** | Order list payment | `orders/page.tsx` | Badges + filters | — | Low | No |
| PAY-AUDIT-019 | **P2** | Payment notifications | SC-NOT gap | Separate SC-NOT gate | H6 | High | Maybe |
| PAY-AUDIT-020 | **P0** | Platform vs business merchant | `payment-env.ts` | **Business connections** (ADP-01) | ADP approve | High | **Yes** |
| PAY-AUDIT-040 | **P3** | Refunds | `payment-refunds.ts`, `007` | Post-launch OD-REFUND | — | High | Maybe |
| PAY-AUDIT-041 | **P1** | Moniepoint multi-provider | Adapter POS only | Moniepoint connection + signature evidence | Gap assess | High | Yes |

## New findings

| ID | Sev | Title | Risk | Resolution | Cx |
|----|-----|-------|------|------------|-----|
| PAY-AUDIT-101 | **P0** | No business connection entity | Wrong tenant settlement | Merchant connection model + migrations | High |
| PAY-AUDIT-102 | **P0** | Webhook secret global | Cross-tenant webhook trust if shared URL | Per-connection secret resolve | High |
| PAY-AUDIT-103 | **P1** | Intent lacks connection_id | Cannot route adapter secrets | Add FK + backfill strategy | Med |
| PAY-AUDIT-104 | **P1** | Moniepoint webhook fail-closed | No production POS events | Evidence + implement verify | High |
| PAY-AUDIT-105 | **P1** | Capability not enforced at checkout | Offers invalid methods | Capability-aware selector | Med |
| PAY-AUDIT-106 | **P2** | Enablement without active connection | Ghost payment methods | Validate on configure API | Low |
| PAY-AUDIT-107 | **P1** | Order lacks payment_method | OD-PAY-01 cannot apply | Column + create order API | Med |
| PAY-AUDIT-108 | **P2** | Paystack WP7 platform keys | Sandbox ok; prod blocker | Transitional profile only | Low |
| PAY-AUDIT-109 | **P2** | Cross-tenant payment tests thin | Data leak | Disposable cases | Med |
| PAY-AUDIT-110 | **P2** | Settlement ownership undocumented in product | Disputes | Business terms + UI copy | Low |

## Blocked (unchanged)

WP7 Gates A–C; live credentials; Moniepoint until contract evidenced.