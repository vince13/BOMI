# Multi-Business staging migration runbook (0092 → 0094 → 0093)

**Status:** Prepared — **do not execute without owner Gate D**  
**Target:** Existing BOMI **staging** Supabase Postgres (`DATABASE_ADMIN_URL`)  
**Connection role:** `postgres` / admin URL (same as prior forms apply scripts)

---

## Stop conditions

| Condition | Action |
|-----------|--------|
| Pre-apply verify unexpectedly **passes** for 0092/0093/0094 | **Stop** — investigate drift; do not blindly re-apply |
| Any post-step verify **fails** | **Stop** — no API/PWA deploy (Gate E) |
| Backup missing or unverified | **Stop** |
| `HOSTED_EXECUTION_APPROVED` not set | Apply scripts **exit 2** |

---

## 0. Pre-flight (owner/ops)

1. Confirm Supabase project = **BOMI staging** (match ops credential sheet / `DATABASE_ADMIN_URL` host).
2. Create named backup, e.g. `.local/backups/bomi-staging-pre-mb-0092-0094-0093-$(date -u +%Y%m%dT%H%M%SZ).dump`
3. Record backup SHA-256 and restore drill evidence (owner ticket).
4. Export pre-apply fingerprints:
   ```bash
   node scripts/database/hosted-migration-ledger-review.mjs | tee evidence/pre-mb-migration-ledger.json
   ```

---

## 1. Pre-apply verification (expect **fail**)

From repo root with `.env.local` pointing at staging admin:

```bash
MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092   # exit 1
MULTI_BUSINESS_0094_VERIFY_ONLY=1 pnpm db:verify-multi-business-0094   # exit 1
MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093   # exit 1
```

Archive JSON output to `evidence/pre-apply-verify-*.json`.

---

## 2. Apply sequence (single maintenance window)

**Transaction model:** Each apply script runs the SQL file as one `query()` — statements auto-commit unless the file contains `BEGIN` (these files do not). Partial failure ⇒ assess ledger + restore if needed.

| Step | Command | SQL file |
|------|---------|----------|
| 1 | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0092` | `database/migrations/0092_multi_business_operating_context.sql` |
| 2 | `MULTI_BUSINESS_0092_VERIFY_ONLY=1 pnpm db:verify-multi-business-0092` | — expect exit **0** |
| 3 | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0094` | `database/migrations/0094_model_a_activation_grant_reconciliation.sql` |
| 4 | `MULTI_BUSINESS_0094_VERIFY_ONLY=1 pnpm db:verify-multi-business-0094` | — expect exit **0** |
| 5 | `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0093` | `database/migrations/0093_multi_business_scope_and_provisioning.sql` |
| 6 | `MULTI_BUSINESS_0093_VERIFY_ONLY=1 pnpm db:verify-multi-business-0093` | — expect exit **0** |

---

## 3. Post-migration integrated checks

```bash
node scripts/database/hosted-migration-ledger-review.mjs | tee evidence/post-mb-migration-ledger.json
pnpm db:verify-forms-0087
pnpm db:verify-forms-0088
pnpm db:verify-forms-0090
pnpm db:verify-forms-0091
```

**API suite (staging credentials):**

```bash
# Point DATABASE_* at staging app/admin poolers; JWT aligned with staging API
pnpm test:multi-business-tranche3
```

Expect **40/40** (includes Model A starter-grant disposable spec).

---

## 4. Application deploy (Gate E — after step 3 passes)

See [MB-WP06 release manifest](../implementation/BOMI-MULTI-BUSINESS-MB-WP06-STAGING-RELEASE-PREPARATION-001.md) §Application.

**Do not deploy** if any migration verify fails.

---

## 5. Rollback

| Scenario | Action |
|----------|--------|
| Apply failed mid-sequence | Restore from step 0 backup; re-run pre-apply verify (expect fail) |
| Apply succeeded but API tests fail | Contain: revert API/PWA to prior deploy; keep schema or restore per owner decision |
| Production | **Out of scope** |