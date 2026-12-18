# SC-PAY INT-02 — Owner decision record 001 (gates A–I)

**Purpose:** Explicit, **independent** owner decisions for hosted staging activation activities.  
**Authority package:** [BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-02-HOSTED-STAGING-ACTIVATION-PACKAGE-001.md)  
**Repository baseline (documentation):** `3a756453562beb38d941ce5a618752f3056efe1e`  
**INT-01 SQL baseline for apply:** `5385704a3aacad6d3c7725b4795f4d169a45bd59` (or owner-documented successor)  
**Staging Supabase project ref:** `wadhuazwjgyvdcfceunu` (reconfirm in Dashboard before any gate)

**Active owner scope (first stage):** Gates **A** and **B** only (independent approvals recorded below). **C–I deferred** until further owner decision. **C** must not run until preflight results are reviewed.

INT-01 / INT-01R **implementation acceptance does not imply** any gate below.

### Reconciliation with R3-H / R4-H (18 December 2026)

Hosted INT-01 **database apply** was executed under **[R3-H / R4-H mandates](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md)** (not under deferred INT-02 Gate **C** approval alone). Mapping:

| INT-02 gate | R3-H / R4-H outcome |
|-------------|---------------------|
| **A** (backup) | Satisfied by R3-H and R4-H Gate A dumps (see execution doc) |
| **B** (preflight) | Satisfied before R4-H |
| **C** (migrate) | **Superseded by R4-H COMMIT** at `c6d5070…` (`0043`–`0050`, `008`, `033`) |
| **D** (post SQL) | **Admin read-only verification complete** after R4-H; **formal Gate D ingress script** not run (W1+W2 **complete** — see record 002) |
| **E** (disposable) | Run at R4-H per execution doc §5 (COD HTTP **3** known failures tracked separately) |
| **F–I** | **Unchanged — not authorized** |

**Webhook ingress:** W1 and W2 **complete** (18 Dec 2026); **Gate D formal script** and **W3** remain **outstanding** — see [owner decision record 002](BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md) and [Gate D / W3 readiness package 001](BOMI-STOREFRONT-COMMERCE-SC-PAY-GATE-D-W3-READINESS-PACKAGE-001.md).

---

## Global constraints

| Constraint | Implication |
|------------|-------------|
| Supabase **Free** — **no PITR** | Full restore reverts the **entire** staging database, not payment schema only. Unrelated data after backup timestamp may be lost. |
| Register vs live | Register lists WP1 through **`0042`** on staging; **Gate B** must confirm — not assumed. |
| Migration order | `0043` → `0044` → `0045` → `0046` → `0047` → `0048` → `0049` → `008_payment_connections.sql` → `033_commerce_payment_connections_rls.sql` |
| Credentials | Never in chat, git, or reports. Use host secret stores only. |
| Paystack | Sandbox-only guards remain; Gate H does **not** authorize live money movement. |
| Moniepoint | Webhook verification stays **fail-closed** until authoritative signature contract is established. |
| Failures / drift | **Stop**; preserve evidence; return to owner — no silent repair. |

---

## Dependency rules (mandatory)

```mermaid
flowchart LR
  A[Gate A backup]
  B[Gate B preflight]
  C[Gate C migrate]
  D[Gate D post SQL]
  E[Gate E disposable]
  F[Gate F deploy]
  G[Gate G credentials]
  H[Gate H Paystack sandbox]
  I[Gate I WP7]

  A -.->|independent| B
  B -->|owner reviews B output then approves C separately| C
  C --> D
  C --> E
  F -.->|independent of C–E| C
  G -.->|independent of F| F
  H -->|needs G + sandbox auth| G
  I -.->|not implied by H or any other| H
```

- **A ⊥ B:** Backup approval does not authorize preflight; preflight approval does not authorize backup.
- **C:** Requires owner review of **actual Gate B results** and **separate** migration approval. Requires completed **Gate A** backup with verified metadata before execution (operational precondition, not a substitute for B).
- **D, E:** Follow **successful C** only. Migration success is **not** proof of security or application behavior.
- **F:** Separate from C–E. Migration approval does **not** authorize deploy.
- **G:** Separate from F. Deploy approval does **not** authorize credentials or outbound provider connectivity.
- **H:** Requires relevant provider setup and **separate** sandbox authorization; **no** live transactions.
- **I:** Not authorized by H or any other gate.
- **Any failure or unexpected drift:** Stop; owner decides next step (rollback txn, restore from A, defer, or revised plan).

---

## Decision summary table

| Gate | Activity | Decision requested | Owner decision | Date | Initials |
|------|----------|-------------------|----------------|------|----------|
| **A** | Fresh staging backup + recovery metadata | Approve / Defer | **Approve** | 2026-12-18 | Owner |
| **B** | Read-only hosted preflight SQL | Approve / Defer | **Approve** | 2026-12-18 | Owner |
| **C** | Apply INT-01 migrations to staging | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **D** | Read-only post-apply verification SQL | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **E** | Disposable regression suites | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **F** | Render staging env / app deploy | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **G** | Provider credentials + outbound connectivity | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **H** | Paystack test webhook + sandbox transactions | Approve / Defer | **Defer** | 2026-12-18 | Owner |
| **I** | WP7 sandbox authorization window | Approve / Defer | **Defer** | 2026-12-18 | Owner |

---

## Gate detail

### Gate A — Staging backup

| | |
|--|--|
| **Scope / outcome** | Full logical backup of Supabase staging (`wadhuazwjgyvdcfceunu`) before INT-01 SQL; recovery metadata recorded. |
| **Preconditions** | Owner confirms correct project; operator has authorized `DATABASE_ADMIN_URL` (or equivalent) **outside** this document. |
| **Excluded** | Preflight, migrations, restore, deploy, credentials, provider activity, WP7. |
| **Completion evidence** | Path to `.dump` (or agreed format), file size, `sha256sum`, PostgreSQL version, `pg_restore --list` success, UTC timestamp, operator identity; backup stored with access controls per activation package §5. |
| **Independent?** | **Yes** — safe to approve without B–I. **Recommended** before C if C will run. Does not authorize B or C. |

### Gate B — Read-only preflight

| | |
|--|--|
| **Scope / outcome** | Execute [`scripts/database/sc-pay-int01-hosted-preflight-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-preflight-readonly.sql) on staging; capture full output. |
| **Preconditions** | Connection targets `wadhuazwjgyvdcfceunu`; read-only session. **No** requirement to complete A first for approval of B itself. |
| **Excluded** | DDL/DML, migrations, backup creation, deploy, credentials, webhooks, transactions, WP7. |
| **Completion evidence** | Saved query output; explicit PASS/FAIL per package §4 (P1–P10); baseline `intent_count` / `order_count` recorded. |
| **Independent?** | **Yes** from A (separate approvals). **Required evidence input** before owner may approve **C**. Does not authorize C by itself. |

### Gate C — Apply INT-01 migrations

| | |
|--|--|
| **Scope / outcome** | Transactional apply of `0043`–`0049`, `008_payment_connections.sql`, `033_commerce_payment_connections_rls.sql` at approved code SHA; audit log (checksums, timestamps). |
| **Preconditions** | **A:** backup exists and integrity verified. **B:** preflight PASS with owner-reviewed output. **C:** explicit owner approval **after** reviewing B. Session/direct DB connection; `HOSTED_EXECUTION_APPROVED=1` if using gated scripts. |
| **Excluded** | Post-verify (D), regression (E), deploy (F), credentials (G), Paystack (H), WP7 (I), production, silent drift repair. |
| **Completion evidence** | Successful `COMMIT`; apply log with git SHA and per-file SHA-256; no rollback; operator note linking to Gate A backup path. |
| **Independent?** | **No** — wait for reviewed B and A preconditions. Approving C does **not** approve D, E, F, G, H, or I. |

### Gate D — Post-apply verification SQL

| | |
|--|--|
| **Scope / outcome** | Read-only run of [`scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql`](../../../scripts/database/sc-pay-int01-hosted-post-verify-readonly.sql); optional update to `BOMI-MIGRATION-REGISTER-001.md` documenting applied migrations. |
| **Preconditions** | **Successful Gate C** (committed transaction). |
| **Excluded** | New migrations, data fixes, deploy, credentials, provider calls, WP7. |
| **Completion evidence** | Saved output matching package §7 expectations; count comparison vs B baseline; register update reference if owner approves doc change separately. |
| **Independent?** | **No** — after C. May be approved in advance but **must not execute** until C succeeds. |

### Gate E — Disposable regression

| | |
|--|--|
| **Scope / outcome** | Run approved local/disposable suites (activation package §7) against **verified** schema semantics; confirms security/behavior beyond DDL. |
| **Preconditions** | **Successful C**; **D** strongly recommended complete first. Repo at `5385704…` or documented successor. |
| **Excluded** | Hosted provider APIs, webhooks, real/sandbox charges, WP7 window, production. |
| **Completion evidence** | Pass logs for: `test:sc-pay-conn-disposable`, `test:sc-pay-int01r-residual-disposable`, `test:sc-pay-int01r-http-disposable`, WP1/WP2 disposable scripts, listed Jest specs — all green. |
| **Independent?** | **No** — after C (and practically after D). Does not authorize F. Note: E runs against disposable/local DB patterns in CI scripts, not a substitute for staged app smoke after F. |

### Gate F — Render / Vercel staging deploy

| | |
|--|--|
| **Scope / outcome** | Deploy approved application commit to staging API/web; env changes needed for INT-01 callers (e.g. COD path using `commerce_public_cod_allowed`). |
| **Preconditions** | Owner-selected commit (typically ≥ `5385704…`). **C–E** may be complete for DB correctness; deploy does not require G/H/I. |
| **Excluded** | SQL migrations (C), credential installation (G), webhook registration (H), WP7 (I), production. |
| **Completion evidence** | Deploy record (service, commit SHA, time); optional `SC_PAY_WP1_VERIFY_ONLY=1` against hosted if approved. |
| **Independent?** | **Yes** from C–E for **approval**; operationally often **after** C–E so API matches schema. F approval does **not** imply G, H, or I. |

### Gate G — Provider credentials and connectivity

| | |
|--|--|
| **Scope / outcome** | Install business/provider secrets in host stores; enable outbound connectivity to approved providers for staging only. |
| **Preconditions** | Owner custody of secrets; may follow F for app to consume secrets — **not** implied by F approval. |
| **Excluded** | Webhook registration (H), transaction execution (H/I), Moniepoint webhook verify until contract defined, live/production keys, secrets in repo. |
| **Completion evidence** | Checklist confirmation secrets set in Render/Vercel/Supabase vault **without values recorded**; connectivity smoke if defined in provider proposal (no secret leakage). |
| **Independent?** | **Yes** from F for approval. Required operational precursor for **H** (Paystack), not for **C–E**. |

### Gate H — Paystack webhook and sandbox transactions

| | |
|--|--|
| **Scope / outcome** | Register **test** webhook; authorized **sandbox** transactions per Paystack sandbox authorization proposal — bounded, non-live. |
| **Preconditions** | **G** (Paystack test credentials); **F** typically required for reachable webhook URL; **separate** sandbox authorization document. Schema **C** and verification **D/E** for payment logic. |
| **Excluded** | Live/production Paystack, Moniepoint webhooks (fail-closed), refunds/transfers outside approved sandbox scope, WP7 Gate A–C unless **I** approved. |
| **Completion evidence** | Webhook registration record (URL id, environment); sandbox transaction IDs in owner-approved log; no credentials in evidence. |
| **Independent?** | **No** for execution — needs G (+ usually F). Approving H does **not** approve **I** or live activity. |

### Gate I — WP7 sandbox authorization window

| | |
|--|--|
| **Scope / outcome** | Resume or execute **WP7** Gates A–C within an owner-bounded sandbox window (architecture package limits). |
| **Preconditions** | Explicit WP7 owner authorization; prior gates as required by WP7 checklist (often C–E, F, G, and possibly H — per WP7 doc, not automatic from H). |
| **Excluded** | Production launch, live provider production keys, scope beyond WP7 charter, automatic approval from any other gate. |
| **Completion evidence** | WP7 gate completion records per SC-PAY WP7 documentation; transaction boundaries respected. |
| **Independent?** | **No** — **never** implied by H or any other gate. Separate **Approve** required. |

---

## Sign-off (owner)

By recording Approve below, the owner authorizes **only** the named gate and scope above, not adjacent gates.

| Gate | Approve / Defer | Owner name | Date (UTC) | Notes |
|------|-----------------|------------|------------|-------|
| A | **Approve** | Owner | 2026-12-18 | Fresh backup; record timestamp, size, project, PG version, recovery metadata; **do not restore**. |
| B | **Approve** | Owner | 2026-12-18 | Read-only preflight on `wadhuazwjgyvdcfceunu`; confirm WP1–`0042` and any INT-01 partial/drift. |
| C | **Defer** | Owner | 2026-12-18 | No migrations until preflight results reviewed. Manual procedure per activation package is acceptable (automation script not required). |
| D | **Defer** | Owner | 2026-12-18 | After C only. |
| E | **Defer** | Owner | 2026-12-18 | Resolve **E vs F** testing dependency before authorizing E. |
| F | **Defer** | Owner | 2026-12-18 | Independent of C approval. |
| G | **Defer** | Owner | 2026-12-18 | **Moniepoint** unverified webhook contract remains **outside** activation scope. |
| H | **Defer** | Owner | 2026-12-18 | Sandbox only; separate from G/F. |
| I | **Defer** | Owner | 2026-12-18 | Not implied by any other gate. |

**Operator execution** requires gate-specific approval plus operational runbooks in the activation package. Stop on failure; return to owner.

---

## Gate A / B execution evidence (2026-12-18)

Executed under owner Approvals **A** and **B** only. **No restore, no migrations, no Gates C–I.**

### Gate A — backup (complete)

| Field | Value |
|-------|--------|
| Supabase project ref | `wadhuazwjgyvdcfceunu` (verified via pooler DB user tenant) |
| Database | `postgres` |
| PostgreSQL (live at backup time) | `17.12` (see preflight identity) |
| Backup UTC timestamp | `2026-12-18T05:07:03Z` (label suffix) |
| File | `.local/backups/bomi-staging-pre-sc-pay-int01-20261218T050703Z.dump` |
| Size | `3,122,446` bytes |
| SHA-256 | `b859373ad470e1365e7b064260bc8f2341cb41a553be77b26bcdfe6d4592fca6` |
| Integrity | `pg_restore --list` succeeded (`3489` TOC entries) |
| Restore performed | **No** |

### Gate B — read-only preflight (complete)

Full step output (no credentials): `.local/sc-pay-int01-preflight-20261218T050703Z.json`

| Check | Result |
|-------|--------|
| Project ref | `wadhuazwjgyvdcfceunu` |
| WP1 tables (0037–0039 proxies) | **Present** (`commerce_payment_intents`, provider events, settings, registry) |
| WP2 / `0042` policy proxy | **`commerce_payment_intents_select` present** |
| INT-01 tables (`0043`–`0046` proxies) | **Absent** |
| `connection_id` on intents | **Absent** |
| Roles `bomi_app`, `bomi_payment_owner`, `bomi_payment_webhook` | **Present** |
| `bomi_app` ∈ `bomi_payment_webhook` (`0041`) | **Yes** |
| `commerce_apply_payment_provider_event` owner | **`bomi_payment_owner`** (`0040` expectation) |
| INT-01 functions (`commerce_public_cod_allowed`, `commerce_create_payment_connection`) | **Absent** |
| Partial INT-01 drift flag | **false** |
| `apply_result` CHECK includes `late_success_review` | **No** (pre-`0049` state; expected before INT-01 apply) |
| Baseline counts | `intent_count` **0**, `order_count` **8** |

**Preflight conclusion:** Hosted staging matches **WP1 through WP2 (`0042`)** expectations and shows **no partial INT-01 application**. Safe to **consider** Gate **C** only after owner reviews this evidence and **separately approves C** (still **Defer** as of this record).

---

## Unresolved dependencies (for owner awareness)

| Item | Note |
|------|------|
| Gate B live evidence | **Resolved 2026-12-18** — preflight PASS; see § Gate A/B execution evidence. |
| `db:apply-sc-pay-int01` | No gated apply script in repo; C may be manual transactional SQL per package §6. |
| Gate E vs staging app | **Owner:** settle E-versus-F dependency **before** authorizing Gate E. E validates disposable/CI paths; staged HTTP behavior may need F + optional hosted verify. |
| Moniepoint | **Outside activation scope** until signature contract verified. Gate G must not include Moniepoint webhook enablement. |
| Manual migration (C) | Missing `db:apply-sc-pay-int01` is **not** a blocker; controlled manual apply per activation package §6 when C is approved. |
| Register update | After D, owner may authorize a separate doc commit for `BOMI-MIGRATION-REGISTER-001.md` — not part of this record unless explicitly added. |

*Gate A backup and Gate B read-only preflight executed 2026-12-18 under owner Approvals A and B only.*