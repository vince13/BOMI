# SC-PAY INT-01 R1 — Migration ownership completion report 001

**Status:** Repository correction committed locally; **not applied to hosted staging**  
**Parent baseline:** `3b830380e86c6a14be6d85aa25624e27c85124b0`  
**Related:** [Gate C remediation plan](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-GATE-C-REMEDIATION-PLAN-001.md) (assessment only)

---

## Root cause

Gate C on Supabase staging (`wadhuazwjgyvdcfceunu`) failed at:

```sql
ALTER TABLE commerce_business_payment_connection OWNER TO bomi_payment_owner;
```

with `permission denied for schema public`.

Hosted `postgres` is not superuser. Migration `0037` grants `bomi_payment_owner` only **`USAGE`** on `public` (not **`CREATE`**). PostgreSQL requires the new owner to hold **`CREATE`** on the containing schema to accept ownership of `public` tables. WP1 payment tables on staging already remain owned by **`postgres`**; only **`bomi`** schema functions were moved to `bomi_payment_owner` (`007`, `0040`).

INT-01 migrations incorrectly assumed `public` table ownership transfer to `bomi_payment_owner` would succeed on hosted Supabase.

---

## Correction (R1)

Removed six `ALTER TABLE … OWNER TO bomi_payment_owner` statements from:

- `0043_commerce_payment_connections.sql` (2)
- `0044_commerce_payment_connection_secrets.sql` (1)
- `0046_commerce_payment_policy_and_methods.sql` (3)

**Hosted / disposable pattern:** `public` INT-01 tables remain owned by the migration role (**`postgres`** on Supabase), matching WP1 commerce payment tables.

**Unchanged:** `008_payment_connections.sql` **SECURITY DEFINER** function ownership (`bomi_payment_owner`), table **GRANTs** to `bomi_payment_owner` for DEFINER DML, `033` FORCE RLS and secret-table deny-all, EXECUTE ACLs.

**Not introduced:** `GRANT CREATE ON SCHEMA public TO bomi_payment_owner`.

---

## Disposable validation (PostgreSQL 16 containers)

| Suite | Result |
|-------|--------|
| `pnpm test:sc-pay-conn-disposable` | **12/12** |
| `pnpm test:sc-pay-int01r-residual-disposable` | **11/11** |
| `pnpm test:sc-pay-wp1-disposable` | **37/37** |

### Ownership / RLS spot-check (full schema + WP1 + INT-01 apply)

| Check | Result |
|-------|--------|
| `commerce_payment_intents`, INT-01 `public` tables | Owner **`postgres`** |
| `commerce_public_cod_allowed`, `commerce_create_payment_connection`, `commerce_apply_payment_provider_event` | Owner **`bomi_payment_owner`** |
| Secret table FORCE RLS | **true** |
| `bomi_app` SELECT on secret table | **0** grants |
| `bomi_payment_owner` CREATE on `public` | **false** |

---

## HTTP disposable (`pnpm test:sc-pay-int01r-http-disposable`)

| Run | Result |
|-----|--------|
| Committed baseline (`3b83038…` migrations) | **7/10** pass |
| R1 working tree (this correction) | **7/10** pass |

The same **three** R2 COD tests fail on baseline and R1: `POST /api/v1/storefront/orders` returns **400** with *“A consent references a policy version that is not active for this storefront.”* (pre-existing fixture/consent issue; **not** introduced by R1).

---

## Hosted staging

**This R1 commit does not apply to hosted staging.** Partial objects from the failed Gate C attempt (`commerce_business_payment_connection`, `_event`; stray `_sc_pay_gate_c_probe`) remain for separate **R3** cleanup authorization. Gate C reapply (**R4**) requires owner approval after R3 and updated migration checksums.

---

## Files changed in R1 commit

- `database/migrations/0043_commerce_payment_connections.sql`
- `database/migrations/0044_commerce_payment_connection_secrets.sql`
- `database/migrations/0046_commerce_payment_policy_and_methods.sql`
- This report