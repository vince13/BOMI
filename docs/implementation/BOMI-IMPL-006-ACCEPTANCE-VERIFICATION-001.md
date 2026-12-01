# BOMI-IMPL-006 acceptance verification 001

Date: 30 November 2026. Status: **review only. This report does not accept the package.**

## 1. Review scope and identity

Reviewed the working tree on branch `main`. HEAD is `00ee05f8e28aba69e9b5cd19c8bdef35de3ac4eb`, “Arrange the remaining packages around the approved P20 order.” That commit does not contain IMPL-006. The implementation is uncommitted.

Compared:

- `docs/implementation/BOMI-IMPL-006.md`, objective and in-scope list.
- `database/migrations/0003_evidence_audit_foundation.sql`.
- `database/policies/003_evidence_audit_rls.sql` and the foundation grants in `database/policies/001_rls_tenant_isolation.sql`.
- `apps/server/src/modules/evidence/application/evidence-access.ts`.
- `packages/permissions/src/catalogue-access.ts`.
- The isolation assertions in `scripts/database/tenant-isolation.mjs`.

IMPL-001, IMPL-002, and IMPL-003 were not reopened. No storage was provisioned. No route was added.

## 2. Specification comparison

The objective says access follows the permission catalogue. The in-scope list says an original is read only when the session holds that exact catalogue permission at that exact node.

The implementation record in the same file then says the registered creator can read that original without `evidence.read`. The SELECT policy implements the record, not the in-scope sentence. Section 3.3 treats that as a discrepancy. The specification file was not edited to remove it.

The rest of the in-scope list matches the code: originals and annotations are separate, audit is append-only and session-attributed, and upload or download parameters are built from the stored row.

## 3. Verification areas

### 3.1 Original evidence integrity

Satisfied for the request role.

`evidence_objects` is the registration. `bomi_app` has SELECT and INSERT only. `bomi.protect_evidence_original` rejects UPDATE and DELETE for every role, including the table owner, before it considers the current user. The same function, when the current user is `bomi_app`, replaces `tenant_id` and `created_by` from the session. The requested node is kept only when that node exists in the session tenant and the session holds `evidence.capture` for that exact node. The object key must start with the session tenant id. Traversal, encoding, and an empty trailing segment are rejected.

`evidence_annotations` is a separate table. Its foreign key points at the original. Its trigger rejects UPDATE and DELETE. It does not write the original’s checksum, key, tenant, or scope. There is no second request-role path that updates `evidence_objects`.

The migration role is not `bomi_app`, so its INSERT skips the grant, creator, and key checks. That is the recorded migration-role boundary, not a request-role path.

This run blocked an original checksum rewrite, an annotation rewrite, and an annotation delete, each with `42501`. A cross-tenant evidence insert was blocked with `23514` because the request role must supply a scope. It did not succeed.

### 3.2 Permission enforcement

Satisfied where a grant is absent. Limited by who may insert a grant, which is section 7.

The catalogue contains four separate codes: `evidence.capture`, `evidence.read`, `evidence.annotate`, and `audit.read`. The hold function matches the session actor, the code, and the same scope. One code does not satisfy another. A business grant does not satisfy another business or a location. `audit.read` cannot be stored on a business. A payment permission cannot be stored in `evidence_permission_grants`.

An UPDATE cannot reactivate a revoked row, change its actor, or move its scope. The request role still cannot insert, update, or delete `permissions` or `permission_conflicts`. This run blocked those catalogue writes with `42501`, the payment grant and the business-scoped audit grant with `23514`, the widened capture attempts with `42501`, and capture after revocation with `42501`.

A new INSERT can create another active grant after revocation. That is grant administration, not reactivation of the revoked row.

### 3.3 Creator access

This conflicts with the approved read rule.

The in-scope sentence allows a read only with the catalogue permission for that node. `evidence_objects_select` also allows the row when `created_by` equals the session actor. The policy comment above it says the original is readable only with `evidence.read`. The comment and the predicate disagree, and the predicate disagrees with the in-scope sentence.

What the predicate does:

- It applies only in the selected tenant, and only while `bomi.is_active_member` is true. That function requires membership status `active`.
- It does not reveal another tenant. This run showed Tenant B reading zero evidence rows.
- It does not reveal another person’s original. The isolation case hid an original created for the other member until `evidence.read` was granted.
- It does let the creator read that original, and annotations whose visibility follows the original, without `evidence.read` and after the capture grant is revoked.
- It is not a cross-tenant or node-wide privilege. It is a bypass of `evidence.read` for the rows that session actor registered.

The creator clause is why `INSERT … RETURNING` can see the new id without `evidence.read`. Removing it without another way to return that id would make `registerEvidenceOriginal` report refusal after a successful insert.

This review did not change the policy. The owner should choose one of these before acceptance:

1. Amend the in-scope sentence so the registering actor may read that one original, and its annotations, in the selected tenant while membership stays active. State that this is not `evidence.read` for the node.
2. Remove the `created_by` alternative and require `evidence.read` for every read, including the registering actor. Adjust registration so success does not depend on that SELECT.

### 3.4 Audit integrity

Satisfied for the request role.

`bomi.record_organisation_change` runs after the permitted insert and calls `bomi.append_audit_event`. The actor is `bomi.current_user_account_id()`. The payload is `to_jsonb(NEW)`. A direct call is rejected because `pg_trigger_depth()` is zero. `bomi_app` has no INSERT, UPDATE, or DELETE on `audit_events`. A BEFORE INSERT trigger also rejects `bomi_app` if INSERT is later granted. The SELECT policy requires `audit.read` at tenant scope.

This run blocked a direct append, a direct insert, an audit update, and an audit delete, each with `42501`. The annotation case recorded the session actor and the note.

No request-role path was found that rewrites an existing audit row. The inherited session-actor residual in section 7 still applies to the value the trigger reads.

### 3.5 Server upload and download preparation

Satisfied within this package. It is not live storage.

`registerEvidenceOriginal`, `openEvidenceOriginal`, and `annotateEvidence` send no actor column. Registration is the insert. The presign callback runs only after a returned row, and the upload parameters use that row’s tenant, key, checksum, size, and content type. The download parameters use the selected row’s tenant and key. `buildR2GetParameters` rejects a key outside that tenant. Hidden rows return `evidence_access_not_granted` and do not presign. The builders set no public ACL. R2 secrets stay in server configuration. `apps/server` still exposes only the health route.

No bucket, upload, or byte comparison was performed.

### 3.6 Session actor residual

Unchanged, and not closed.

IMPL-006 reads `bomi.user_account_id`. It does not verify a token. A credential that can assume `bomi_app` can still set that value before a trigger or policy reads it. The server functions do not accept an actor id, and the original trigger overwrites a supplied `created_by`. That removes a request-field path. It does not remove the inherited credential path.

## 4. Commands and results

Run on 30 November 2026 against this working tree. Exit code 0 for the sequence.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | Prisma schema valid |
| `pnpm test` | 11 suites, 48 tests, passed |
| `pnpm typecheck` | Passed, including a second Prisma validation |
| `pnpm lint` | Passed |
| `pnpm test:isolation` | Passed, including session lifecycle |

These are this run’s results. They are not copied from the earlier implementation note.

The passing tests include the creator-read behaviour. A passing isolation run therefore does not show that every read uses `evidence.read`.

## 5. Evidence references

- Read rule: `docs/implementation/BOMI-IMPL-006.md`, in-scope list.
- Creator predicate: `database/policies/003_evidence_audit_rls.sql`, `evidence_objects_select`.
- Original trigger: `database/migrations/0003_evidence_audit_foundation.sql`, `bomi.protect_evidence_original`.
- Annotation trigger: same file, `bomi.reject_unauthorised_annotation`.
- Audit writer: same file, `bomi.append_audit_event`.
- Server path: `apps/server/src/modules/evidence/application/evidence-access.ts`.
- Isolation cases: `scripts/database/tenant-isolation.mjs`.

## 6. Defects and unresolved questions

| Item | Kind | Consequence | Smallest resolution |
| --- | --- | --- | --- |
| Creator read without `evidence.read` | Specification conflict | The registering actor can read that original and its annotations without the catalogue read permission, including after capture is revoked | Owner chooses option 1 or 2 in section 3.3. Do not treat the package as matching the in-scope sentence until then |
| Annotation probe uses two error texts | Implementation defect | A session can tell whether an evidence id exists in the selected tenant without `evidence.read`. It does not reveal the key, checksum, or note | Raise one refusal for a missing original and a missing annotation grant |
| Evidence suspension is not its own isolation case | Verification gap | The evidence policies call `bomi.is_active_member`, and that predicate is tested for organisations and for session open. This run did not suspend a member and then select evidence | Add that case when the read rule is settled |

The annotation probe is small enough to correct without a new package. It was left unchanged so this review would not alter the security behaviour it is reporting.

## 7. Residual boundaries

These remain visible. They are not closed by this review.

**Session actor integrity.** A `bomi_app` credential can set the session actor. IMPL-006 did not add a request actor field and did not solve the inherited IMPL-002 exception.

**Evidence permission-grant administration.** Any active member can insert an evidence permission grant, including one for themselves. The operation then checks that grant. Revocation blocks the old row. It does not block a new row. Who may grant access is not an approval control. IMPL-005 owns approval enforcement.

**Storage and byte verification.** A row in `evidence_objects` is a registration. It does not show that bytes exist in Cloudflare R2, or that those bytes match `checksum_sha256`. No bucket was created, no file was uploaded, and no checksum was compared with stored bytes. This package is not operational object storage. Bucket, upload, download, and byte verification remain a separate owner gate.

## 8. Acceptance recommendation

**Not ready for owner acceptance.**

The original, annotation, audit, catalogue, scope, and server-preparation controls hold for the request role, and this run’s checks passed. The read path does not match the approved sentence that a read requires the catalogue permission. That choice changes who can see an original. It should be made by the owner before acceptance.

## 9. Authority of this report

This document records the review. It does not accept BOMI-IMPL-006, does not change IMPL-001, IMPL-002, or IMPL-003, and does not authorise IMPL-004 implementation.

## 10. Remediation after the owner chose Option 2

On 30 November 2026 the owner required Option 2: `evidence.read` is mandatory for every original read, including the actor who registered it. The same permission applies to annotations. This section records that correction. It does not accept the package.

The SELECT policy on `evidence_objects` now requires an active membership, the selected tenant, a node, and `evidence.read` at that exact node. The registering-actor alternative has been removed. The annotation SELECT policy requires `evidence.read` on the original's node. `bomi.reject_unauthorised_annotation` uses one refusal, `evidence annotation is not granted`, when the original is absent or the annotation grant is absent. Registration inserts the original without `RETURNING`. A following SELECT returns the row only when `evidence.read` is held. When that SELECT sees nothing, the server does not build an upload URL.

The commands below were run after this correction, on the same working tree, after the workforce tables were also present. Exit code 0.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | Prisma schema valid |
| `pnpm test` | 12 suites, 51 tests, passed |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed |
| `pnpm test:isolation` | Passed on PostgreSQL 16.16, including session lifecycle |

The isolation log for this run includes `passed: evidence access follows the catalogue and originals stay unchanged`. The cases inside that section show the registering actor hidden without `evidence.read`, visible with it, hidden again after revocation, another member hidden, an annotation that does not reveal the original or the note, and Tenant B reading zero evidence rows. A later case suspends the membership and the original disappears, then restores the membership and the original is visible again while the grant is still active. A business grant still does not cover another business or a location.

Section 3.3 described the conflict that this correction removes. Section 6's annotation-probe item is corrected by the single refusal. The evidence-suspension gap in that table is covered by the suspend-and-restore case in this run. The residuals in section 7 remain: session actor, grant administration, and registration without stored bytes.

IMPL-004 was implemented afterwards under a separate owner instruction. That implementation does not accept IMPL-006.

## 11. Owner acceptance

On 30 November 2026 the project owner accepted BOMI-IMPL-006 after Option 2 and the remediation in section 10. The acceptance record is `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md`. Sections 1 to 10 stay as written.
