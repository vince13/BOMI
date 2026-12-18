# SC-PAY owner sign-off pack 001

**Prepared:** 17 December 2026  
**Baseline commit:** `9b81126b40431effcd00e91ff265b274d6924096`  
**Purpose:** Enable explicit owner decisions before **SC-PAY-INT-01** — **not** implementation authorization.  
**Canonical register:** [OWNER-DECISION-REGISTER-ARCH-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-DECISION-REGISTER-ARCH-001.md)

---

## Part A — Already accepted (do not re-sign)

| ID | Topic |
|----|--------|
| OD-ARCH-01 | Business-owned merchant connections |
| OD-ARCH-02 | Multiple providers per business |
| OD-ARCH-03 | Multiple merchant accounts per provider when necessary |
| OD-SETTLE-01 | Settlement to business provider merchant account; BOMI not fund holder |
| OD-PAYSTACK-01 | WP7 platform Paystack keys = transitional test infrastructure only |

**Policy and security below remain SIGN-OFF unless marked deferred.**

---

## Part B — Outstanding SIGN-OFF decision sheets

### OD-PAY-01 — Payment and fulfilment policy

| Field | Content |
|-------|---------|
| **Question** | Approve the complete OD-PAY-01 policy in [OD-PAY-01-PROPOSAL-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OD-PAY-01-PROPOSAL-001.md) as the implementation contract for order payment methods, fulfilment gates, intents, retries, and late-success handling? |
| **Proposed resolution** | Adopt six payment methods, business-default COD off, intent failure ≠ order failure, late success → review queue, prepaid fulfilment gates, `commerce.payment.exception` for break-glass (see Part C). |
| **Alternatives** | (A) Defer `pos_prepaid` until Moniepoint evidenced — delays Moniepoint-first pilots. (B) Auto-fail order on intent failure — simpler ops, higher wrongful-cancel risk. (C) Auto-reopen cancelled orders on late payment — **rejected** (unsafe). |
| **Implications** | Requires migrations 0046/0046b; changes `orders.ts` / DEFINER behaviour; operator training on review queue and exceptions. |
| **Dependencies** | OD-EXCEPTION-01 (permission); OD-COD-01 (aligns with same policy doc). Blocks INT-01c. |
| **Recommended choice** | **Approve** proposed policy as written. |
| **Approval wording** | *"I approve OD-PAY-01: the payment and fulfilment policy in BOMI-STOREFRONT-COMMERCE-SC-PAY-OD-PAY-01-PROPOSAL-001.md revision final design closure."* |
| **If deferred** | INT-01c, customer checkout, and fulfilment gates cannot ship; Paystack/Moinepoint connection UX lacks rules. |

---

### OD-CRED-01 — Credential encryption and key custody

| Field | Content |
|-------|---------|
| **Question** | Approve storing per-connection provider secrets encrypted with platform master keys `PAYMENT_CREDENTIAL_KEYS` + `PAYMENT_CREDENTIAL_KEY_VERSION` on Render (mirroring storefront credential pattern)? |
| **Proposed resolution** | Yes — server-only AEAD; operators never read plaintext secrets; status API only. |
| **Alternatives** | External KMS/Vault (stronger, more ops); per-business keys in Render (rejected — scale). |
| **Implications** | Owner/infra controls Render secret rotation; loss of master key requires re-entry of merchant secrets. |
| **Dependencies** | Blocks INT-01a, migration 0044. Prerequisite for OD-INT-01. |
| **Recommended choice** | **Approve** Render-hosted master keys for staging/production BOMI API. |
| **Approval wording** | *"I approve OD-CRED-01: PAYMENT_CREDENTIAL_KEYS custody on Render for encrypted business payment connection secrets."* |
| **If deferred** | No lawful storage for business-owned Paystack/Moniepoint keys in product. |

---

### OD-CRED-03 — Credential rotation grace period

| Field | Content |
|-------|---------|
| **Question** | Approve a **24-hour** grace window where previous and new webhook signing secrets both validate during rotation? |
| **Proposed resolution** | 24h default (configurable); both `whsec_` versions active in verification list. |
| **Alternatives** | 0h (hard cut — webhook loss risk); 72h (longer exposure). |
| **Implications** | Slightly wider window for old secret compromise during rotation; ops must complete rotation within window. |
| **Dependencies** | OD-CRED-01. Implementation detail in credential design doc. |
| **Recommended choice** | **Approve 24 hours** unless operator SLA needs 48h. |
| **Approval wording** | *"I approve OD-CRED-03: 24-hour webhook secret rotation grace period (unless otherwise noted: ___ hours)."* |
| **If deferred** | Implementation picks default 24h only if OD-CRED-01 approved and owner delegates — **prefer explicit sign-off**. |

---

### OD-CONN-01 — Webhook routing and connection resolution

| Field | Content |
|-------|---------|
| **Question** | Approve primary webhook pattern: single URL per provider → resolve intent by **server-issued `provider_reference`** → `connection_id` → per-connection signing secret; optional per-connection URL only when provider requires it? |
| **Proposed resolution** | Yes — see [WEBHOOK-ROUTING-DESIGN-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-WEBHOOK-ROUTING-DESIGN-001.md). Merchant id / metadata is **defense in depth only**, not sole routing key. |
| **Alternatives** | Per-connection URLs only (simpler secret pick, heavy dashboard ops). |
| **Implications** | Requires intent lookup index; fail-closed on unknown reference, bad signature, revoked connection. |
| **Dependencies** | OD-CRED-01; blocks INT-01a2. Prerequisite for OD-INT-01. |
| **Recommended choice** | **Approve** primary reference-based routing with optional Moniepoint URL exception. |
| **Approval wording** | *"I approve OD-CONN-01: reference-based webhook connection resolution with optional per-connection URL where provider requires."* |
| **If deferred** | Cannot implement per-business webhooks safely. |

---

### OD-EXCEPTION-01 — Payment exception permission

| Field | Content |
|-------|---------|
| **Question** | Approve dedicated permission `commerce.payment.exception` for fulfilment break-glass when `payment_status ≠ paid`, with mandatory audit (actor, reason, order/intent ids, before/after state)? |
| **Proposed resolution** | Yes — separate from casual `commerce.order.manage`. |
| **Alternatives** | Reuse `commerce.payment.operate` only (weaker separation). Dual-control two-person approve (stronger — can add later). |
| **Implications** | Permission seed in 0048; audit table/events; access grant discipline. |
| **Dependencies** | Part of OD-PAY-01 fulfilment gates. |
| **Recommended choice** | **Approve** dedicated exception permission + audit. |
| **Approval wording** | *"I approve OD-EXCEPTION-01: commerce.payment.exception with mandatory audit for fulfilment without verified payment."* |
| **If deferred** | OD-PAY-01 cannot be fully implemented. |

---

### OD-COD-01 — Cash on delivery / collection policy

| Field | Content |
|-------|---------|
| **Question** | Approve business-level `cod_allowed` default **OFF**, with storefront **restrict-only** (never override business off)? |
| **Proposed resolution** | Yes — `commerce_business_payment_policy` + `commerce_storefront_payment_policy` (0046). |
| **Alternatives** | Storefront may enable COD independently (rejected — business risk). COD always off v1 (over-restrictive). |
| **Implications** | Operator UX for business vs storefront settings; delivery vs collection both use same COD flags unless extended later. |
| **Dependencies** | Subset of OD-PAY-01; can sign with OD-PAY-01. |
| **Recommended choice** | **Approve** business master off + storefront restrict-only. |
| **Approval wording** | *"I approve OD-COD-01: COD business-default-off; storefront may restrict but not enable if business disallows."* |
| **If deferred** | COD methods ambiguous in checkout. |

---

### OD-MONIE-02 — Moniepoint-first pilot priority

| Field | Content |
|-------|---------|
| **Question** | Approve roadmap priority: businesses that choose Moniepoint may complete **connection + pos_prepaid** path before Paystack redirect is required for those businesses (not global Paystack block)? |
| **Proposed resolution** | Per-business provider choice; INT-01 supports mock + architecture for both; SC-PAY-MONIEPOINT-CONN-01 before Paystack conn for Moniepoint-selected pilots. |
| **Alternatives** | Require Paystack online first for all (rejects mandate). Parallel only after both complete (slower). |
| **Implications** | Does **not** authorize Moniepoint production webhooks (still OD-MONIE-01 deferred / fail-closed). |
| **Dependencies** | OD-PAY-01 `pos_prepaid`; INT-01 sequence. |
| **Recommended choice** | **Approve** per-business Moniepoint-first pilot ordering. |
| **Approval wording** | *"I approve OD-MONIE-02: Moniepoint-first pilot path for businesses that select Moniepoint, without requiring Paystack for those businesses first."* |
| **If deferred** | Roadmap ordering unclear for D Sams–class businesses. |

---

### OD-INT-01 — Authorization to begin SC-PAY-INT-01 implementation

| Field | Content |
|-------|---------|
| **Question** | Authorize **local/disposable implementation only** of SC-PAY-INT-01 per [INT-01-SCOPE-REVISION-002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-SCOPE-REVISION-002.md)? |
| **Proposed resolution** | Grant implementation after **OD-PAY-01, OD-CRED-01, OD-CONN-01** signed; recommend also OD-EXCEPTION-01, OD-COD-01, OD-CRED-03, OD-MONIE-02. |
| **Alternatives** | Phased INT-01 (01a only first) — acceptable if owner names scope in approval. |
| **Implications** | Code + migration **files** in repo; **does not** authorize hosted apply, deploy, credentials, or providers (Part F). |
| **Dependencies** | Minimum: OD-PAY-01, OD-CRED-01, OD-CONN-01. |
| **Recommended choice** | Sign after policy + credential + webhook decisions. |
| **Approval wording** | *"I approve OD-INT-01: begin SC-PAY-INT-01 implementation (mock connections, migrations as files, tests) only; no hosted SQL, deploy, or live provider actions without separate approval."* |
| **If deferred** | No implementation work starts. |

---

## Part C — OD-PAY-01 full policy (for sign-off review)

**Status:** Proposed — **not approved** until OD-PAY-01 approval wording recorded.

### Payment methods

| Method | Requires verified electronic payment before normal fulfilment? | Provider examples |
|--------|----------------------------------------------------------------|-----------------|
| `online_prepaid` | **Yes** (`paid`) | Paystack redirect |
| `pos_prepaid` | **Yes** (`paid`) | Moniepoint pos_push / terminal / transfer_notification |
| `cash_on_delivery` | **No** (COD policy) | — |
| `cash_on_collection` | **No** (COD policy) | — |
| `manual_offline` | **Yes** until operator `commerce.payment.operate` confirm | Bank transfer |
| `not_required` | **No** | Legacy/sample |

### Fulfilment transitions requiring verified payment

When `payment_method ∈ { online_prepaid, pos_prepaid, manual_offline }`:

- `pending` → `confirmed` (and subsequent `preparing`, `ready`, `out_for_delivery`, `completed`) require `payment_status = paid` **OR** audited `commerce.payment.exception`.

**COD methods:** Normal fulfilment allowed if business `cod_allowed` and storefront not `cod_restricted`. Payment may be marked `paid` at handover via `operate`.

**Delivery vs collection:** Same payment rules; existing fulfilment graph still enforces delivery-only `out_for_delivery` (`commerceOrderTransitions`).

### COD control

| Layer | Can enable COD? | Can disable COD? |
|-------|-----------------|------------------|
| Business `cod_allowed` | Master switch (default **false**) | Yes |
| Storefront `cod_restricted` | **No** if business off | Yes (tighten) |

**Owner decision:** Storefront **cannot** override business-level COD OFF — **proposed; included in OD-COD-01.**

### POS confirmation without provider verification (Moniepoint)

Until **OD-MONIE-01** (authoritative webhook contract):

- Production Moniepoint webhooks remain **fail-closed**.
- INT-01 / pilots: **`pos_prepaid` only with mock connection** OR manual `operate` / audited exception — **not** unverified webhook acceptance.
- When contract evidenced: webhook signature required for auto-`paid`; else operator `operate` with audit.

### Failed / expired intents

| Event | Order `payment_status` | Intent | Retry? |
|-------|------------------------|--------|--------|
| Intent `failed` (webhook) | Stays `pending` (not auto `failed`) | `failed` | Yes if order open |
| Intent `abandoned` (expiry 30m) | Unchanged | `abandoned` | New intent, new idempotency key |
| Operator abandons checkout | May set `failed` via policy | Terminal | Business rules |

### Superseded intent

New attempt → new `Idempotency-Key` → new intent; prior non-terminal → `abandoned` reason `superseded`; **one non-terminal intent per order**.

### Late success after cancellation

Provider success when order `cancelled` or `completed` → apply event if valid amount → **`commerce_payment_late_success_review`** — **no** automatic return to fulfilment pipeline.

### Exceptions

| Who | Permission | Evidence |
|-----|------------|----------|
| Authorised operator | `commerce.payment.exception` | Reason text, order id, intent id, before/after `payment_status` and fulfilment `status` if changed |

### Connection states vs in-flight payments

| Status | New checkout | Webhooks for existing intent references |
|--------|--------------|----------------------------------------|
| `active` | Yes | Yes |
| `degraded` | **No** | **Yes** (valid signature) |
| `revoked` / `expired` | No | **No** (401) |
| `draft` / `pending_verification` | No | No |

### Outages

| Scenario | Behaviour |
|----------|-----------|
| Provider API down at init | Init fails; order stays `pending`; retry later |
| Webhook delayed | Customer poll intent; reconcile via `operate` when approved |
| BOMI degraded connection | No new checkouts; process in-flight webhooks |

---

## Part D — Credential and webhook security (sign-off context)

### OD-CRED-01 + OD-CRED-03 + OD-CONN-01 together

| Topic | Design answer |
|-------|----------------|
| **Where keys live** | `PAYMENT_CREDENTIAL_KEYS` on **Render** (BOMI API service); owner/infra controls rotation. |
| **Connection secrets** | AES-GCM (or equivalent) in `commerce_business_payment_connection_secret.ciphertext`; per-slot version rows. |
| **Who decrypts** | SECURITY DEFINER functions owned by `bomi_payment_owner`; **not** operator SQL sessions. |
| **RLS** | Connection table: business-scoped SELECT; secret table: **FORCE RLS, deny all** to `bomi_app`. |
| **Operator visibility** | `outboundReady` / `webhookReady` / `missing[]` per connection (no secret values). |
| **Rotation** | New row active; old webhook secret valid during **OD-CRED-03** grace; then inactive. |
| **Revocation** | Connection `revoked`; ciphertext zeroized; webhooks 401. |
| **Webhook → connection** | Lookup intent by `(provider, provider_reference)` → `connection_id` → decrypt **that** secret → verify HMAC. |
| **Untrusted merchant id** | Must **not** alone select connection; reference binds intent created at init. |
| **Unknown reference** | 401/404; no apply. |
| **Replay** | Paystack time tolerance + duplicate `provider_event_id`. |
| **Revoked connection** | Reject before apply. |
| **Shared endpoint + per-connection secrets** | **Yes** — cryptographic proof uses secret tied to intent's connection. |
| **Per-merchant URL fallback** | `.../payments/:provider/:connectionId` — still require signature + reference match. |

**Fail-closed:** Do not accept webhooks without verified signature (Moniepoint remains false until OD-MONIE-01).

---

## Part E — Implementation readiness (0043–0049 + INT-01)

### Owner decisions (this pack)

All Part B SIGN-OFF rows.

### Agent can finalize during INT-01 (no extra owner gate)

- Exact AEAD wire format; connection API request shapes; UI copy; Playwright selectors.
- Partial unique index wording for one non-terminal intent.
- `test:sc-pay-conn-disposable` case list.

### Deferred / later gate

| Item | Gate |
|------|------|
| Hosted migration apply | **R4-H COMPLETE** (18 Dec 2026) — [R3/R4 execution evidence](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md) |
| W1/W2 webhook DB pool on staging | **COMPLETE** — git `7529f74`; Gate D script + W3 **separate authorization** — [readiness package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-GATE-D-W3-READINESS-PACKAGE-001.md) |
| OD-CRED-02 live keys | Live pilot |
| OD-MONIE-01 Moniepoint signatures | SC-PAY-MONIEPOINT-CONN-01 prod |
| OD-REFUND-01 | Post-v1 |
| OD-CAP-01 capability unlock | After INT-01 |

### Technical checklist before first hosted apply

- Secret table RLS + DEFINER ownership (`0049`, `bomi_payment_owner`).
- Index on intents `(provider, provider_reference)` for webhook path.
- `provider_reference` uniqueness per provider (existing generation in `007`).
- Cross-tenant disposable tests.
- Legacy intents: `connection_id` NULL; env transitional profile for WP7 only.
- Permissions `connect`, `exception`, `operate`, `configure`, `read` seeded (`0048`).
- Connection audit events required on create/rotate/revoke/verify fail.

---

## Part F — INT-01 authorization boundary

| OD-INT-01 approves | OD-INT-01 does **not** authorize |
|--------------------|----------------------------------|
| Application code for INT-01 scope | Hosted SQL / migration **apply** |
| Migration SQL **files** in repo | Render/Vercel deploy or env secrets |
| Local/disposable tests | Paystack/Moniepoint API calls |
| Mock webhook paths | Webhook dashboard registration |
| | Real/synthetic provider transactions |
| | Refunds, transfers |
| | WP7 Gate A–C execution |
| | Requesting credentials in chat |

**WP7:** Remains paused at Gate A.  
**Moniepoint:** Webhook verification stays fail-closed until OD-MONIE-01 evidence.

**INT-01 sequence (summary):** 01a migrations+mock connections → 01a2 webhook routing → 01c OD-PAY-01 → 01b UI → 01d–e customer → 01f–g ops → 01h tests. See INT-01 scope doc.

---

## Part G — Deferred decisions (reopening conditions)

| ID | Status | Reopen when |
|----|--------|-------------|
| OD-CRED-02 | Deferred | Before first **live** merchant pilot |
| OD-MONIE-01 | Deferred | Before Moniepoint **production** webhooks |
| OD-REFUND-01 | Deferred | Refund feature proposal |
| OD-CAP-01 | Deferred | After INT-01 proves settings path |

---

## Part H — Owner signature record

**Superseded by** [OWNER-APPROVAL-RECORD-001](BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-APPROVAL-RECORD-001.md) (17 December 2026).

| ID | Approved (date) | Notes |
|----|-----------------|-------|
| OD-PAY-01 | **Yes** 2026-12-17 | POS qualification |
| OD-CRED-01 | **Staging** 2026-12-17 | Production → OD-CRED-02 |
| OD-CRED-03 | **Yes** 2026-12-17 | 24h grace |
| OD-CONN-01 | **Yes** 2026-12-17 | Revoked in-flight path |
| OD-EXCEPTION-01 | **Yes** 2026-12-17 | |
| OD-COD-01 | **Yes** 2026-12-17 | |
| OD-MONIE-02 | **Yes** 2026-12-17 | Not prod webhooks |
| OD-INT-01 | **Yes** 2026-12-17 | Exclusions in approval record |

---

## Contradictions / open technical notes

1. INT-01 preconditions text says "OD-CRED-01 accepted" — **SIGN-OFF required** (register accurate).
2. Terminal intent statuses for partial unique index — implementation must align with `payment-types.ts` list.
3. `payment_status = failed` operator path — OD-PAY-01 allows but does not define UI; implementation detail.
4. WP7 synthetic connection row — naming and cutover to business connections TBD at INT-01a (OD-PAYSTACK-01 accepted direction only).