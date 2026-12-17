# Webhook routing design 001

**Status:** Design closure for implementation

## Goals

1. **Cryptographically reliable** mapping: verified signature ⇒ exactly one connection secret.
2. Support **business-owned** `whsec_` / Moniepoint secrets per connection.
3. Preserve existing ingress: `POST /api/v1/commerce/webhooks/payments/:provider`.

## Primary pattern — common ingress + reference resolution

```text
Request → raw body preserved → extract provider_reference (after optional pre-parse)
         → SELECT intent by (provider, provider_reference) FOR SHARE
         → connection_id from intent
         → load active webhook secret for connection
         → adapter.verifyWebhook(headers, rawBody, secret)
         → normalize → apply
```

**Why reliable:** `provider_reference` is **server-generated**, unique per intent (`007`), immutable; HMAC verified with secret bound to intent's `connection_id`. Attacker cannot forge without secret; wrong secret fails verification.

**Paystack:** `Paystack-Signature` over `t + "." + rawBody` with connection's `whsec_` list.

**Moniepoint:** When contract evidenced, same pattern with connection subscription secret; until then verify returns false (fail-closed).

## Paystack metadata reinforcement (defense in depth)

On initialize, adapter stores Paystack `reference` = BOMI `provider_reference` (existing). Optional metadata: `bomi_connection_id`, `bomi_intent_id` (non-secret). Webhook payload `data.reference` must match intent; mismatch → reject.

## Secondary pattern — per-connection URL (optional)

`POST .../webhooks/payments/paystack/:connectionId`

| Use when | Pros | Cons |
|----------|------|------|
| Provider cannot route by reference alone | Direct secret lookup | UUID in URL must not be guessable; rate-limit; still verify signature |

**Moniepoint exception:** If POS subscription **requires** per-merchant URL, register `.../moniepoint/{connectionId}` for those connections only; **still** verify signature and match reference to intent.

## Ingress hardening

| Control | Detail |
|---------|--------|
| No secret in URL path | `connectionId` is UUID v4 — not authorization alone |
| Constant-time compare | Existing signature modules |
| Replay | Paystack timestamp tolerance; event id idempotency (`007`) |
| Revoked connection | 401 before decrypt |
| Degraded connection | Accept webhooks for **existing** references only |

## Transitional WP7

Single platform `whsec` on Render maps to synthetic staging connection row; same resolution code path (intent → connection).

## Not authorized in this design task

Dashboard registration, live pings, or provider API calls.