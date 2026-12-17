# Credential security design 001

## Principles

1. Provider secrets **never** in browser, API JSON, logs, git, or docs.
2. Decryption only in **server process** during initialize / webhook / verify worker.
3. **Business-scoped** ACL: `commerce.payment.connect` (proposed) + existing `commerce.payment.configure`.
4. Rotation **without** downtime: versioned secret rows, active pointer on connection.

## Reference pattern (existing)

Storefront HMAC credentials: `commerce_storefront_credentials` + `credential-crypto.ts` with `STOREFRONT_CREDENTIAL_KEYS` / version env (`commerce.controller.ts` credential routes). **Reuse same KMS/versioning approach** for payment connection secrets.

## Proposed storage

| Column / store | Content |
|----------------|---------|
| `connection_secret.ciphertext` | AEAD encrypt(api_secret, webhook_secret bundles per provider) |
| `connection_secret.key_version` | Matches platform `PAYMENT_CREDENTIAL_KEY_VERSION` |
| `connection_secret.active` | Single active version per slot type |

**Render / env:** platform master keys only (`PAYMENT_CREDENTIAL_KEYS` comma-separated, analogous to storefront). **Not** per-business keys in Render.

## Access paths

| Operation | Actor | Mechanism |
|-----------|-------|-----------|
| Create connection | Operator JWT | INSERT draft + encrypt secrets server-side |
| Rotate | Operator | New secret row; mark old inactive after grace |
| Revoke | Operator | `revoked` + zeroize active secret row |
| Initialize payment | Storefront HMAC | Resolve connection id from enablement; decrypt in adapter factory |
| Webhook | Provider | Lookup connection by reference; decrypt signing secret |
| Read status | Operator | `outboundReady` / `webhookReady` / `missing[]` — **same shape as** `ProviderCredentialStatus` (`payment-credentials.ts`) per connection |

## Paystack-specific slots

- `api_secret` → `sk_test_` / `sk_live_` per connection environment.
- `webhook_secret` → `whsec_` list (rotation).
- **WP7 transitional:** platform env may satisfy a designated **staging sandbox connection profile** until business connections exist — document as exception, not target.

## Moniepoint-specific slots

- `subscription_secret` / POS webhook secret — **contract unverified** (`moniepoint-webhook-security.ts` fail-closed).
- Outbound API keys: **not wired** (`payment-credentials.ts` sets `outboundReady: false`).

## Logging

Continue `redactProviderConfig` patterns; extend to connection audit. Never log decrypted material; Paystack evidence helper pattern (`redactPaystackEvidence` in harness).

## Failure modes

| Condition | Behavior |
|-----------|----------|
| Missing secret | Connection `draft`; checkout hidden |
| Decrypt failure | 503 operational alert; fail-closed |
| Revoked connection | Webhook 401; init 409 `connection_revoked` |
| Wrong tenant lookup | 404 / 401 uniform |

## Owner decisions

See OD-CRED-01..03 in owner decision register (key custody, live key approval, rotation SLA).