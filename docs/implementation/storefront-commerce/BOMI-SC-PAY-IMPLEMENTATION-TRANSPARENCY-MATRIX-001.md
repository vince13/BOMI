# Payment implementation transparency matrix (WP05)

**SC-PAY programme status (unchanged):** `CONTROLLED DEFERRAL — PROVIDER ACTIVATION AWAITING CREDENTIALS`  
Canonical deferral: `BOMI-STOREFRONT-COMMERCE-SC-PAY-CONTROLLED-DEFERRAL-001.md`  
Gate D / W1 / W2 evidence preserved; **W3, WP7, provider activation excluded.**

| Capability | Status | Code / route | Tests / evidence |
|------------|--------|--------------|------------------|
| Provider connection model | **IC** | `payment-connections.ts`, migrations `0043+` | SC-PAY disposable suites (when Docker available) |
| Business-owned connections | **IC** | Commerce payments APIs | |
| Multiple connections | **IC** | Schema + manager UI | |
| Provider selection per business | **IC** | Enablements | |
| Payment methods per order | **IC** | Policy/methods migrations `0046` | |
| Checkout payment-intent creation | **IC** | `payments.ts`, BFF `/api/store/[slug]/payments/intents` | Mock checkout Playwright config |
| Redirect/modal flow | **P** | Provider adapter (Paystack) | Not activated |
| Return URL handling | **IC** | Web routes | |
| Webhook ingress + signature | **IC** | `payment-webhook-*` | Gate D PASS (hosted evidence in deferral package) |
| Webhook→connection routing | **IC** | INT-01 packages | |
| Reconciliation / late success | **IC** | Migration `0049` | |
| Operator Payments screen | **IC** | `/storefront/[id]/payments`, `PaymentsManager.tsx` | |
| Owner provider readiness UI | **IC** | Read-only states; no fake “connected” | |
| COD / POS | **IC** | Policy rows | SC-ORD COD ×3 **out of scope** |
| Secret storage | **IC** | Connection secrets migration | Not exposed to browser |
| Settlement / BOMI holds funds | **NI** — merchant-of-record provider-side | Documented architecture packs | |

## What the owner can inspect **today** (frontend)

| Inspectable | Route | Requires |
|-------------|-------|----------|
| Storefront setup + preview | `/storefront`, `/storefront/[id]/preview` | Commerce grants |
| Payment **configuration** UI | `/storefront/[id]/payments` | `commerce.payment.read` |
| Public template (if env set) | `/store/[configured-slug]` | Vercel template env + Render credentials |
| **Live** card payment as customer | **No** | Provider credentials + activation (deferred) |

Settings APIs existing ≠ customer can pay online.