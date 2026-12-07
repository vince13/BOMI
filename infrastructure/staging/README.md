# BOMI staging (Supabase)

**Project id (local CLI):** `bomi-staging`
**Path:** `infrastructure/staging/` — separate from `task5u-local-supabase` and from dev Postgres on **54329**.

## Local Supabase stack (BOMI-dedicated)

| Service | Loopback port |
| ------- | ------------- |
| API (Kong) | **54351** |
| Postgres (direct) | **54352** |
| Shadow DB | 54350 |
| Supavisor pooler | **54353** (transaction mode; tenant external_id **`pooler-dev`**, not `bomi-staging`) |

**Start / stop** (from this directory, requires Docker):

```bash
cd infrastructure/staging
# Use HTTPS DNS if Docker’s 192.168.5.1:53 forwarder fails (see BOMI-STAGING-PROVISIONING-RECOVERY-001.md)
npm exec supabase -- start --dns-resolver https --ignore-health-check
npm exec supabase -- stop
npm exec supabase -- status
```

After `status` shows healthy DB, apply the reviewed baseline (**0001–0014** only — pre-onboarding):

```bash
export DATABASE_ADMIN_URL="postgresql://postgres:postgres@127.0.0.1:54352/postgres"
node ../../scripts/database/apply-reviewed-sql-baseline.mjs
node ../../scripts/database/bomi-staging-preflight-queries.mjs
```

Use `npm exec supabase -- status` for direct DB/API URLs. **Pooler (local CLI):** user `{role}.pooler-dev`, `sslmode=disable`, e.g. `bomi_login.pooler-dev` for app rehearsal (`bomi-staging-pooler-rehearsal.mjs`). **Do not commit credentials.**

## Hosted execution (Supabase Free — owner approved)

**Tier:** **Supabase Free** — **$0**; Pro / PITR / paid add-ons **not approved**.  
**AUTH-FREE + hosted migration/assurance:** `BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md` §8 (**OWNER-APPROVED 7 Dec 2026**).  
**Feasibility:** `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md`  
**Runbook:** `docs/implementation/BOMI-IMPL-017-HOSTED-EXECUTION-RUNBOOK-001.md`

**CLI auth required** before provision: `npm exec supabase -- login` (or `SUPABASE_ACCESS_TOKEN`). Confirm **≤ 2** active Free projects via `projects list`.

```bash
# After project exists and DATABASE_ADMIN_URL is set:
npm run db:hosted-head-check
# BASELINE_THROUGH_0014 required before:
HOSTED_EXECUTION_APPROVED=1 node scripts/database/apply-onboarding-migrations.mjs
npm run db:hosted-onboarding-post-check
```

## Hosted Supabase Free (ADR-012 cloud staging)

```bash
npm exec supabase -- login
npm exec supabase -- orgs list
npm exec supabase -- projects list
npm exec supabase -- projects create bomi-staging \
  --org-id <ORG_ID> \
  --region eu-central-1 \
  --db-password '<generated-strong-password>' \
  --yes
```

**Do not** pass `--plan pro`, `--size …`, or enable PITR. Stop if billing demands a card or paid commitment.

**Linked hosted project (non-secret):**

| Field | Value |
| ----- | ----- |
| Name | **BOMI** (dedicated IMPL-017 staging; not `OkposiDigital Project` / `lmlodqvidnuatjesybrj`) |
| Project ref | `wadhuazwjgyvdcfceunu` |
| Org ID | `pditffeyvrnsanjtumvy` |
| Tier | **Free** (owner directive; verify dashboard billing — no Pro/PITR) |
| Region | **West EU (Ireland)** (`eu-west-1`) — preferred was `eu-central-1`; **do not recreate** for region alone |
| CLI link | `npm exec supabase -- link --project-ref wadhuazwjgyvdcfceunu` (done 7 Dec 2026) |
| Environment | `staging` / non-production |
| Created | 2026-12-07 UTC |
| DB host | `db.wadhuazwjgyvdcfceunu.supabase.co` |
| Pooler host | `aws-0-eu-west-1.pooler.supabase.com` (tenant `wadhuazwjgyvdcfceunu`) |

### Hosted credentials (secrets)

**IMPL-017 database scripts** (`apply-reviewed-sql-baseline.mjs`, `hosted-migration-head-check.mjs`, `apply-onboarding-migrations.mjs`, pooler rehearsal, etc.) read **`process.env` only** — they do **not** load `.env` / `.env.local` automatically.

| Location | Used by | Required? |
| -------- | ------- | ----------- |
| **Repository root** `.env.local` | Documented convention; Nest/web may use separately | Add **`DATABASE_ADMIN_URL`** here (gitignored) |
| `infrastructure/staging/.env.local` | Supabase CLI local stack (gitignored under `supabase/.`) | **Not** required for hosted migration scripts |

After adding `DATABASE_ADMIN_URL` at repo root, run hosted steps from **repository root** with env injected, e.g.:

```bash
cd /path/to/BOMI
set -a && source .env.local && set +a   # or export DATABASE_ADMIN_URL=… manually
npm run db:hosted-head-check
```

Do not commit credentials. Backups: `npm run db:hosted-free-backup` → `.local/backups/` (gitignored).

### WP05 application pooler login (ops)

Hosted API uses **`bomi_login.{project-ref}`** on transaction pooler port **6543**, not the session `postgres.*` migration URL. Set **`BOMI_LOGIN_POOLER_PASSWORD`** in root `.env.local` after `ALTER ROLE bomi_login LOGIN PASSWORD` (see `scripts/database/bomi-staging-pooler-rehearsal.mjs` with `SUPABASE_POOLER_HOST=aws-0-eu-west-1.pooler.supabase.com`).  
Staging seed: `node scripts/database/hosted-staging-seed.mjs`.  
Deploy helpers: `scripts/hosted/deploy-fly-staging.sh`, `infrastructure/render.yaml`, `scripts/hosted/configure-vercel-bomi-api-url.sh`.

**IMPL-017 onboarding batch (`0015`–`016`)** remains a separate owner authorisation after baseline + preflight pass on the chosen target.

## Scripts

| Script | Purpose |
| ------ | ------- |
| `scripts/database/apply-reviewed-sql-baseline.mjs` | Migration role apply through `0014` + policies |
| `scripts/database/bomi-staging-preflight-queries.mjs` | Read-only preflight §2.2 catalogue checks |
| `scripts/database/bomi-staging-pooler-rehearsal.mjs` | Transaction pooler GUC/`SET LOCAL ROLE` rehearsal (requires Supavisor tenant routing) |

## Known issues (7 Dec 2026)

See **`docs/implementation/BOMI-STAGING-PROVISIONING-RECOVERY-001.md`** for Docker DNS, health-check flags, and Option A harness behaviour.

- Reviewed SQL is unchanged; `apply-reviewed-sql-baseline.mjs` skips redundant `ALTER ROLE` hardening on non-superuser migration sessions and verifies role attributes instead.

Do not commit credentials.