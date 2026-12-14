# BOMI Storefront Commerce — SC-REG registry and service-authentication hardening

**Status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**
**Date:** 14 December 2026
**Workstream:** G — Storefront Commerce
**Package:** SC-REG — Storefront Registry and Service Authentication
**Implementation authority:** Local implementation accepted 14 December 2026. Hosted staging deployment separately authorised after the bounded acceptance review; production launch not performed.
**Owner acceptance:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** 14 December 2026 (engineering commit `c07cb3e28a6f5f4a8decc72c16c0b421b72ba777`; acceptance evidence `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`). Hosted application/verification is not implied by local acceptance.

---

## 1. Scope delivered

SC-REG reuses the accepted SC-FND registry, credential, HMAC, nonce, rate-limit and request-runner foundation. It does not rebuild those capabilities.

- Encryption-key versioning and re-encryption of active credentials.
- Credential ownership, issuance, revocation, rotation and recovery runbook.
- Nonce, rate-limit and authentication-event retention/cleanup.
- Authentication security events, posture endpoint and alert definitions.
- Trusted-proxy/client-IP hardening with fail-closed behaviour.
- Regression tests for rotation, recovery, cleanup, proxy trust, replay and rate-limit isolation.
- Hosted staging verification procedure.

## 2. Encryption-key versioning and rotation

### Configuration

`STOREFRONT_CREDENTIAL_KEYS` is a JSON object mapping key version to a 32-byte base64 or 64-character hex key:

```json
{ "1": "<base64-or-hex-key>", "2": "<base64-or-hex-key>" }
```

`STOREFRONT_CREDENTIAL_KEY_VERSION` selects the active version. When unset, the highest configured version is active. The single-key `STOREFRONT_CREDENTIAL_KEY` form remains supported for compatible deployments.

New credentials are encrypted with the active version. Existing credentials continue to decrypt with the version stored on their row. A missing active version or missing old version fails closed with `storefront_auth_not_configured`.

### Rotation procedure

1. Add the new key as version `N+1` alongside every key still referenced by credentials. Keep the old active version unchanged.
2. Deploy the expanded key set. Confirm health and a test credential decrypts.
3. Change the active version to `N+1`; keep all old versions present.
4. Call `POST /api/v1/commerce/storefronts/:id/credentials/rotate-encryption` for each storefront. This decrypts each active credential with its stored version and re-encrypts it with the active version. Signing secrets do not change, so clients are not interrupted.
5. Verify all active credentials report key version `N+1` and sign correctly.
6. Observe for a full rollback window, then remove the old key after a backup.

Re-encryption is executed only through `bomi.storefront_reencrypt_credential`, which requires `commerce.storefront.write` and permits ciphertext/key-version change only while the controlled transaction-local re-encryption flag is set.

### Recovery

- A lost key version is unrecoverable for credentials encrypted with it. Revoke those credentials and issue replacements.
- Do not reuse or guess key material.
- A failed rotation rolls back the transaction; no credential is left half-re-encrypted.
- Credential revocation is immediate; rotation of the signing secret requires issuing a new credential and updating the BFF.

## 3. Credential lifecycle

| Operation             | Authority                                              | Behaviour                                                              |
| --------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------- |
| Issue                 | `commerce.storefront.write` at the storefront business | Plaintext signing secret returned once; hash + encrypted secret stored |
| List metadata         | `commerce.storefront.write`                            | Never returns secrets                                                  |
| Revoke                | `commerce.storefront.write`                            | Status `revoked`; cannot be reactivated                                |
| Rotate signing secret | `commerce.storefront.write`                            | Revokes active credentials, issues a replacement                       |
| Rotate encryption key | `commerce.storefront.write`                            | Re-encrypts active credentials to the active key version               |
| Use                   | Verified HMAC only                                     | Operator JWT and Supabase service-role keys are not accepted           |

Ownership: the storefront’s owning business owns the credential; BOMI platform operations own the encryption-key set and hosted rotation runbook. D Sams uses the credential only server-side in its BFF.

## 4. Retention and cleanup

New function: `bomi.storefront_security_cleanup(nonce_hours, rate_limit_hours, auth_event_days)`.

Default retention:

- nonce rows: 24 hours after expiry;
- fixed-window rate counters: 48 hours after their window;
- authentication events: 30 days.

Implementation:

- `StorefrontSecurityMaintenanceService` runs an unref’d interval, default 60 minutes, configurable with `STOREFRONT_SECURITY_CLEANUP_INTERVAL_MINUTES`; `0` disables it.
- `pnpm db:storefront-security-cleanup` runs one cleanup against `DATABASE_URL_APP`/`DATABASE_URL`.
- Cleanup is function-only, no request actor, and deletes only operational security state. It never deletes credentials, orders, consents, audit events or evidence.
- Cleanup failures are logged as `storefront.security_cleanup_failed` and retried on the next interval.

## 5. Authentication monitoring

New function-only table `commerce_storefront_auth_events` records outcome (`allowed`, `denied`, `rate_limited`), reason, IP, path, tenant/storefront/credential when known, and timestamp. It stores no body, signature, token or secret.

Recorded reasons include:

`missing_headers`, `invalid_header_format`, `stale_timestamp`, `unknown_credential`, `credential_revoked`, `credential_expired`, `credential_key_unavailable`, `credential_integrity_failed`, `signature_invalid`, `nonce_replay`, `auth_rate_limit`, `credential_rate_limit`, `ok`.

The endpoint `GET /api/v1/commerce/security/posture?windowMinutes=60` requires tenant-root `commerce.storefront.write` and returns:

- active/revoked credential counts;
- credentials expiring within seven days;
- authentication event counts grouped by outcome/reason and last seen.

### Alert definitions

| Alert                    | Condition                                  | Action                                                          |
| ------------------------ | ------------------------------------------ | --------------------------------------------------------------- |
| Replay detected          | `nonce_replay` events > 0 in 5 minutes     | Treat as credential/clock investigation; revoke if unexplained  |
| Auth denial spike        | `denied` > 20/minute                       | Inspect reason mix and source IPs; check BFF clock/signature    |
| Rate-limit saturation    | `rate_limited` > 100/minute                | Check abuse, proxy IP configuration and credential distribution |
| Credential expiry        | posture `expiringWithin7Days` > 0          | Reissue/rotate before expiry                                    |
| Key version failure      | `credential_key_unavailable` > 0           | Restore the required key version; do not delete rows            |
| Cleanup failure          | `storefront.security_cleanup_failed` event | Check DB availability and retry                                 |
| Auth-event write failure | `storefront_auth_event_record_failed`      | Check DB privileges/functions; restore monitoring               |

No paid monitoring service was introduced. These definitions are actionable through structured logs and the posture endpoint.

## 6. Trusted-proxy and client-IP resolution

`resolveClientIp` behaves as follows:

- default: use the socket peer and **ignore** `x-forwarded-for`;
- forwarded headers are used only when the peer matches `STOREFRONT_TRUSTED_PROXY_CIDRS`;
- `STOREFRONT_TRUST_PROXY_HOPS` defaults to 1 and selects from the right of the forwarded chain;
- IPv4-mapped addresses are normalised;
- invalid CIDR configuration fails closed to the socket peer;
- invalid forwarded values are ignored.

Hosted deployments must configure the exact proxy CIDRs; do not use a wildcard.

## 7. Failure modes reviewed

| Failure                         | Behaviour                                                                 |
| ------------------------------- | ------------------------------------------------------------------------- |
| Missing active key version      | Credential issue/use/rotation fails closed                                |
| Missing old key during rotation | Rotation returns `storefront_auth_not_configured`; transaction rolls back |
| Lost encryption key             | Credential secret is unrecoverable; revoke/reissue                        |
| Proxy config missing/wrong      | Forwarded headers ignored; rate limiting uses socket peer                 |
| Cleanup database failure        | Logged; no request-path failure; next interval retries                    |
| Auth-event insert failure       | Structured error log; request authentication is not bypassed              |
| Clock skew                      | Timestamp window rejects stale/future requests; BFF must sync time        |
| Credential revocation           | Immediate 401 on subsequent requests                                      |

### SC-REG rollback and recovery

SC-REG is additive. Rollback order is: drop the auth-event policies/table, drop the SC-REG functions, then restore the SC-FND credential-update trigger function if the SC-REG replacement is being withdrawn. Credentials already re-encrypted to a newer key version remain valid while that key is retained; do not delete a key that still has encrypted rows. Key removal is a separate post-rotation decision after every active credential is migrated. No hosted rollback has been executed.

## 8. Staging verification procedure (requires separate authorisation)

1. Owner authorises hosted migration, environment changes and staging credentials.
2. Take and verify a hosted backup.
3. Apply `0031`, `005` and `028` after the already-reviewed `0030`/`004`/`027`.
4. Configure `STOREFRONT_CREDENTIAL_KEYS` with old + new versions, active version, trusted-proxy CIDRs/hops, retention/interval settings.
5. Verify the auth-events table is RLS/FORCE RLS with no direct `bomi_app` grant and the new functions are executable.
6. Issue a disposable staging credential; call catalogue; confirm `allowed` event and no secret in logs.
7. Replay a request; confirm 401 and `nonce_replay` event.
8. Rotate encryption for one staging storefront; confirm `key_version` advances and the same signing secret still authenticates.
9. Run cleanup; confirm only old operational rows are deleted and recent rows remain.
10. Call posture; capture counts and alert thresholds.
11. Remove staging credentials after evidence capture. Do not remove keys until all credentials are migrated and the owner approves.
12. Record evidence without secrets: function presence, policy/RLS counts, key versions, rotation counts, auth-event reasons, cleanup counts, HTTP statuses.

## 9. Verification evidence

Local run on 14 December 2026:

| Check                | Result                                                                   |
| -------------------- | ------------------------------------------------------------------------ |
| `pnpm test`          | **66 suites passed, 11 skipped; 250 tests passed, 47 skipped** (14 Dec acceptance run) |
| `pnpm typecheck`     | All workspace projects passed; Prisma valid                              |
| `pnpm build`         | Server and web builds passed                                             |
| ESLint changed files | Passed                                                                   |
| Disposable suite     | **64/64** checks, including 19 Jest integration/acceptance tests         |
| Key rotation         | v1 credential re-encrypted to v2; secret unchanged; second run rotates 0 |
| Cleanup              | old nonce/rate/auth rows deleted; recent rows retained                   |
| Proxy trust          | forwarded ignored by default/untrusted peers; used for trusted CIDR      |
| Replay               | HTTP replay rejected; auth event recorded                                |
| Rate-limit isolation | independent buckets allow/deny independently                             |

## 10. Residual risks and hosted prerequisites

- Hosted key provisioning, key backup and actual key rotation execution are not performed.
- Hosted proxy CIDR values and alert routing are not configured.
- Alert delivery/transport depends on the hosting log/metrics integration; no paid service added.
- Authentication-event growth depends on the cleanup schedule being enabled.
- Branch/location-specific commerce permission resolution remains deferred.
- Hosted staging evidence, environment changes, migration and deployment require separate authorisation.
- SC-REG does not implement customer accounts, payments, notifications or the shared template.

## 11. Package handover

SC-REG locally delivers operational hardening for the existing registry/auth foundation. SC-FND remains accepted locally and unchanged. SC-CAT and SC-DEL can proceed concurrently on their reduced, non-overlapping scopes; neither should rebuild SC-FND or SC-REG contracts.

**Acceptance review note (14 December 2026):** The bounded combined acceptance review verified expiry, revocation, rotation, replay, rate limiting, security-event persistence, posture reporting and credential separation over real HTTP. It found and fixed a defect in `database/functions/005_storefront_registry_operations.sql`: auth events with `credential_id = NULL` (for example pre-credential rate limiting) accessed fields on an unassigned PL/pgSQL record and were not persisted. The function now uses scalar tenant/storefront variables; disposable 64/64 and HTTP rate-limit/auth-event checks pass. Hosted staging application of the corrected 005 is recorded in the migration register, acceptance report and staging deployment report. Hosted credential issuance currently fails closed until the owner configures `STOREFRONT_CREDENTIAL_KEYS` / `STOREFRONT_CREDENTIAL_KEY_VERSION` on the Render service; see `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`.
