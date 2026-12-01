# BOMI-IMPL-006

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026. The owner accepted `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md` and the tree at `1555b6666cb272ddd830161b5da85fd61b8c9371`. This acceptance does not commit, push, or provision anything.

Name: Evidence and audit foundation.

## Objective

Give later packages one place to preserve original evidence and append-only history. Access follows the permission catalogue. An annotation is not the original. An investigation or a management report is not this package.

## In scope

- Register an original evidence object at one organisational node.
- Keep that original unchanged. A later note is a separate row.
- Read an original, or add a note, only when the session holds that exact catalogue permission at that exact node.
- Read audit history only when the session holds `audit.read` for the selected tenant.
- Write audit history from the change trigger. The actor is the session actor. The request role cannot insert or rewrite history.
- Build a private upload or download from the stored row after the database has accepted the operation.

## Left to later packages

- IMPL-010 owns assurance investigations, evidence review, and management reports.
- IMPL-005 owns approval routing and separation-of-duties enforcement.
- IMPL-004 owns employment and workforce assignment.
- Creating a storage bucket, uploading bytes, and checking those bytes against the registered checksum remain an owner gate. This package does not do them.

## Implementation record

The migration is `database/migrations/0003_evidence_audit_foundation.sql`. Policies are `database/policies/003_evidence_audit_rls.sql`.

Catalogue permissions added by the migration role: `evidence.capture`, `evidence.read`, `evidence.annotate`, and `audit.read`. The request role still cannot insert, update, or delete the catalogue or a separation-of-duties rule. An evidence grant cannot name a payment permission.

`evidence_permission_grants` names one actor, one of those four permissions, and one scope. A capture grant does not allow read or annotation. A business grant does not cover another business or a location under it. `audit.read` is tenant scoped. Revoking a grant cannot be reversed by changing the actor or restoring the grant.

The request role inserts an original into `evidence_objects`. The trigger keeps the session tenant, sets `created_by` from the session, requires the capture grant, and rejects a key outside that tenant. Update and delete of an original are rejected. Every read of that original requires `evidence.read` at the same node, including a read by the actor who registered it. Registering the original does not grant the read.

`evidence_annotations` stores the note. The annotation trigger checks `evidence.annotate` for the original's node and returns one refusal when the original is missing or the annotation grant is missing. Reading the note requires `evidence.read` for that same node. The note does not change the checksum, key, or bytes. An annotation cannot be updated or deleted by the request role.

`bomi.append_audit_event` writes the audit row and takes the actor from the session. A direct call is rejected. The request role has no insert on `audit_events`.

The server functions are `registerEvidenceOriginal`, `openEvidenceOriginal`, and `annotateEvidence`. They send no actor id. An upload or download is built from the stored row, and only after the database accepts the operation. There is no HTTP route.

## Verification

On 30 November 2026 the owner required `evidence.read` for every original read, including the registering actor. The same permission is required to read an annotation. After that correction, Prisma validation passed, `pnpm test` passed 12 suites and 51 tests, typecheck and lint passed, and `pnpm test:isolation` exited 0 on PostgreSQL 16.16.

The isolation run showed: the registering actor cannot read the original without `evidence.read`; the same actor can read it with that grant; revoking the grant hides it again; another member without the grant cannot read it; an annotation insert does not reveal the original or the note without `evidence.read`; a business grant does not cover another business or a location; Tenant B sees no Tenant A evidence; suspending membership hides the original on the next statement and restoring membership shows it again while the grant remains active.

The earlier 48-test run described a creator-read exception. That exception has been removed.

## Acceptance

The owner accepted this package on 30 November 2026, on `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md`. The review that preceded acceptance stays in that file.

Conditions carried forward:

1. The IMPL-002 exception remains. A credential that can assume `bomi_app` can still set the session actor before a trigger reads it.
2. No storage bucket was created. Registration is not proof that bytes were stored or that they match the checksum.
3. Who may grant `evidence.capture`, `evidence.read`, `evidence.annotate`, or `audit.read` was left with IMPL-005. On 30 November 2026 the owner required `access.manage_grants` at the exact scope. `audit.read` remains tenant scoped. That rule is recorded in `BOMI-IMPL-005.md`. It does not change the accepted evidence model or the requirement that every read uses `evidence.read`.
4. The migration role can insert an original without a capture grant. The request role cannot.

Acceptance does not authorise IMPL-005.

## Boundaries that remain

A credential that can assume `bomi_app` can still set the session actor before a trigger reads it. That is the inherited IMPL-002 exception.

An evidence permission grant requires `access.manage_grants` at the exact scope. An active membership does not confer that authority. The protected operation checks the grant. IMPL-005 records the rule.

The migration role can insert an original without a capture grant. The request role cannot.

No bucket was created. Registration is not proof that the object was stored. No byte verification was run.
