# BOMI — MVP standard production deployment package

**ID:** MVP-STD-DEPLOY-001  
**Tracker:** [BOMI-MVP-LAUNCH-TRACKER-001.md](./BOMI-MVP-LAUNCH-TRACKER-001.md) steps **6.27–6.35**  
**Gap mirror:** [BOMI-MVP-USER-READY-GAP-REGISTER-001.md](./BOMI-MVP-USER-READY-GAP-REGISTER-001.md) section **E**

Single repeatable path to deploy **Render API + Vercel PWA + Postgres DDL** for a controlled pilot (D Sams first). Owner Gate F (**6.11–6.18**) stays **open** and runs in parallel.

---

## 1. Targets (reference)

| Surface | Host                                                                | Health                                               |
| ------- | ------------------------------------------------------------------- | ---------------------------------------------------- |
| API     | `BOMI_API_URL` → Render service **BOMI** (`bomi-gtxf.onrender.com`) | `GET /health`, `GET /docs-json`                      |
| PWA     | `BOMI_PRODUCTION_PWA_URL` → Vercel (`bomi-murex.vercel.app`)        | `GET /`                                              |
| DB      | Supabase Postgres                                                   | `DATABASE_URL_APP` (API), `DATABASE_ADMIN_URL` (DDL) |

---

## 2. Environment contract

### Render (Nest API — **required**)

| Variable                                                                 | Secret | Purpose                                                                 |
| ------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------- |
| `DATABASE_URL_APP`                                                       | yes    | Request path / RLS                                                      |
| `SUPABASE_JWT_SECRET`                                                    | yes    | JWT verify                                                              |
| `SUPABASE_JWT_ISSUER`                                                    | no     | `https://<project>.supabase.co/auth/v1`                                 |
| `SUPABASE_JWT_AUDIENCE`                                                  | no     | `authenticated`                                                         |
| `SUPABASE_URL`                                                           | no     | Auth admin + invites                                                    |
| `SUPABASE_SERVICE_ROLE_KEY`                                              | yes    | **Server only** — tenant invites                                        |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | yes    | Evidence bytes (pilot)                                                  |
| `BOMI_PUBLIC_APP_URL`                                                    | no     | Public PWA origin used for invitation `redirect_to` (`…/auth/callback`) |
| `BOMI_OPERATOR_LOGIN_ENABLED`                                            | no     | `false` in production; hides operator assurance login                   |
| `PORT`                                                                   | no     | `4000`                                                                  |
| `NODE_ENV`                                                               | no     | `production`                                                            |

Authoritative Blueprint: [`render.yaml`](../../render.yaml) (sync with `infrastructure/render.yaml`).

### Supabase Auth (dashboard — **required for invitations**)

| Setting                  | Value                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| Site URL                 | `BOMI_PUBLIC_APP_URL`                                                                    |
| Additional redirect URLs | `${BOMI_PUBLIC_APP_URL}/auth/callback`                                                   |
| Email flow               | Implicit (tokens in URL fragment) — the app consumes `#access_token` at `/auth/callback` |
| SMTP                     | Default Supabase SMTP is rate-limited; custom SMTP (e.g. Resend) is an owner decision    |
| Public sign-up           | **Disabled** — accounts are created by administrator invitation only                     |

### Vercel (Next PWA — **required**)

| Variable                     | Secret | Purpose           |
| ---------------------------- | ------ | ----------------- |
| `BOMI_API_URL`               | no     | Proxy to Render   |
| `SUPABASE_URL`               | no     | Customer login    |
| `SUPABASE_ANON_KEY`          | yes    | Customer login    |
| `BOMI_CUSTOMER_AUTH_ENABLED` | no     | `true` production |

**Must not set on Vercel:** `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_*`, `R2_*`, `STOREFRONT_CREDENTIAL_KEYS`, `STOREFRONT_CREDENTIAL_KEY`, `COMMERCE_PUBLIC_MEDIA_BUCKET`.

**Workstream G storefront additions (14 December 2026):**

- Render API (server only): `STOREFRONT_CREDENTIAL_KEYS` (JSON version→32-byte base64/hex key), `STOREFRONT_CREDENTIAL_KEY_VERSION` (default/highest configured version), optional `STOREFRONT_TRUSTED_PROXY_CIDRS`/`STOREFRONT_TRUST_PROXY_HOPS`, retention/cleanup settings, and — only when a separate public media bucket/CDN exists — `COMMERCE_PUBLIC_MEDIA_BUCKET` and `COMMERCE_PUBLIC_MEDIA_BASE_URL`.
- Vercel web (server-side only, no public prefix): `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX`, `STOREFRONT_TEMPLATE_SIGNING_SECRET`, optional `BOMI_STOREFRONT_API_URL` (defaults to `BOMI_API_URL`) and `BOMI_STOREFRONT_DEMO_MODE=1` for sample exposure. Keep storefront signing secrets server-side; browser code only calls `/api/store/*` BFF routes.
- Blueprint files (`render.yaml`, `infrastructure/render.yaml`) declare the new API keys with `sync: false` so values remain owner/dashboard-managed and are never committed.

### Local / CI (post-deploy verification)

| Variable                                          | Purpose                         |
| ------------------------------------------------- | ------------------------------- |
| `DATABASE_ADMIN_URL`                              | DDL reconcile + migration apply |
| `SUPABASE_JWT_SECRET`                             | Mint probe JWTs                 |
| `BOMI_CUSTOMER_TEST_EMAIL/PASSWORD`               | Optional `m6:pwa-forms`         |
| `HOSTED_DSAMS_TENANT`, `HOSTED_DSAMS_BUSINESS_ID` | D Sams smoke scope              |

Verify presence (no values logged): `pnpm mvp:verify-deploy-env`

---

## 3. Database apply order (hosted)

1. Core programme through **0017+** (already on production for D Sams).
2. IMPL-018 bundle: **0019 / 0020 / 0021** — `node scripts/database/hosted-impl-018-reconcile.mjs`
3. **0022** invite fix — `pnpm db:apply-provision-0022` (idempotent `CREATE OR REPLACE`)
4. **0023** grant-update fix — `pnpm db:apply-grant-update-0023` (idempotent; requires `HOSTED_EXECUTION_APPROVED=1`)
5. Reconcile: `pnpm db:reconcile-impl-018` must show `mig_0022_provision_fix` and `mig_0023_provisioned_by_fix` ✅

`HOSTED_EXECUTION_APPROVED=1` required for destructive apply scripts per project policy.

---

## 4. Deploy sequence (every release)

```text
1. git push main → Render auto-deploy (API) + Vercel auto-deploy (PWA) OR manual promote
2. pnpm db:reconcile-impl-018          # DDL head incl. 0022
3. pnpm mvp:standard-deploy-preflight   # env + warm + m6:hosted-suite
4. Optional: pnpm m6:pwa-forms          # D Sams customer creds
5. Record: `evidence/BOMI-MVP-STANDARD-DEPLOY-PREFLIGHT-<YYYYMMDD>.json` (written on preflight PASS) and optional `BOMI-M6-HOSTED-CLOSEOUT-<date>.json`
6. Owner: MR walkthrough 6.23 when wording matters externally
```

---

## 5. Pass / fail

| Gate            | Command                              | Pass                                                                                                                                                                            |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DDL             | `pnpm db:reconcile-impl-018`         | `ok: true`, `mig_0022_provision_fix: true`                                                                                                                                      |
| Ops env (local) | `pnpm mvp:verify-deploy-env`         | `ok: true`                                                                                                                                                                      |
| Hosted          | `pnpm mvp:standard-deploy-preflight` | exit 0, `m6_invite_posture_ok` in suite                                                                                                                                         |
| PWA forms       | `pnpm m6:pwa-forms`                  | all tests pass (optional if MR done). macOS 13+: uses **system Chrome** (`PLAYWRIGHT_CHROME=chrome` in script); else `pnpm --filter @bomi/web exec playwright install chromium` |

---

## 6. Discovered gaps closed by this package

| Gap                                                       | Fix                                  |
| --------------------------------------------------------- | ------------------------------------ |
| Render missing `SUPABASE_URL`                             | Blueprint + ops checklist            |
| `provision_tenant_login_membership` ambiguous `tenant_id` | Migration **0022**                   |
| Invite probe used wrong JWT actor                         | `m6:invite-posture` uses submitter   |
| No single preflight                                       | `mvp:standard-deploy-preflight`      |
| Env drift Vercel vs Render                                | `verify-mvp-standard-deploy-env.mjs` |
| Blueprint missing R2 + service role                       | `render.yaml` updated                |

---

## 7. Explicitly open (not part of standard deploy gate)

- Owner **6.11–6.18** Gate F programme
- Owner **6.23** MR witness, **6.25** signed declaration
- GATE-PROD, RES, full R9 closure
