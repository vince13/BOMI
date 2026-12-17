# Credential security design 001

**Revision:** 1.1 — RLS and decryption closure

## Principles

Unchanged: secrets never in client/logs/git; business-scoped ACL; versioned rotation.

## Encryption

| Item | Design |
|------|--------|
| Algorithm | AEAD (same family as `credential-crypto.ts` for storefront credentials) |
| Master keys | `PAYMENT_CREDENTIAL_KEYS` + `PAYMENT_CREDENTIAL_KEY_VERSION` on Render only (OD-CRED-01) |
| Plaintext shape | Provider-specific JSON bundle encrypted as one blob per version |
| Slots | Paystack: `api_secret`, `webhook_secrets[]`; Moniepoint: `subscription_secret`, future `api_secret` |

## Secret table access model

| Role | `connection` table | `connection_secret` table |
|------|-------------------|---------------------------|
| `bomi_app` (operator session) | SELECT via RLS (business scope) | **No direct SELECT** |
| `bomi_payment_webhook` | No | **No direct SELECT** |
| `bomi_payment_owner` DEFINER | Mutations | Decrypt inside DEFINER functions only |

**RLS (proposed `0049` policy file):**

- `commerce_business_payment_connection`: SELECT where `business_id` passes operator read or storefront session join.
- `commerce_business_payment_connection_secret`: **FORCE RLS**; policy **deny all** for `bomi_app`; no policy for direct access — only DEFINER `bomi.payment_connection_decrypt(connection_id, slot)` returns void and sets session GUC for adapter factory one-shot use (never returns secret to SQL client).

**Decryption authorization:**

| Caller | Path |
|--------|------|
| `commerce_create_payment_intent` path | DEFINER after enablement check |
| Webhook ingest | DEFINER after intent resolved |
| Verify/reconcile worker | DEFINER + `commerce.payment.operate` assert |
| Operator | **Never** — status API only |

## Rotation and revocation

- New `connection_secret` row → `active=true`; previous `active=false` after webhook grace window (configurable minutes, default 24h).
- Revoke: set connection `revoked`; delete ciphertext or overwrite; audit `revoked`.

## WP7 transitional profile

Platform env may back **synthetic** `connection_id` on staging for Paystack sandbox only (OD-PAYSTACK-01 accepted); not used for production connections.

## Failure modes

Unchanged from 001 + decrypt failure → connection `degraded`, alert ops, no new checkout.

## Credential recovery (owner obligation — INT-01)

Document for operators (no secrets in doc):

1. **Master key rotation:** re-wrap all `connection_secret` ciphertext with new `PAYMENT_CREDENTIAL_KEY_VERSION` using offline/admin tool.
2. **Master key loss:** connections marked `degraded`; merchants must re-submit secrets via connect UI; audit `secrets_updated`.
3. **Staging vs production:** OD-CRED-01 approved **staging only**; production keys require OD-CRED-02 isolation before live pilot.