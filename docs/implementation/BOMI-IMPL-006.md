# BOMI-IMPL-006

Status: **implemented, not accepted**. The owner authorised this package on 30 November 2026. Acceptance is a separate decision.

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

The request role inserts an original into `evidence_objects`. The trigger keeps the session tenant, sets `created_by` from the session, requires the capture grant, and rejects a key outside that tenant. Update and delete of an original are rejected. The registered creator can read that original. Another member needs `evidence.read` for the same node.

`evidence_annotations` stores the note. The annotation trigger checks `evidence.annotate` for the original's node. The note does not change the checksum, key, or bytes. An annotation cannot be updated or deleted by the request role.

`bomi.append_audit_event` writes the audit row and takes the actor from the session. A direct call is rejected. The request role has no insert on `audit_events`.

The server functions are `registerEvidenceOriginal`, `openEvidenceOriginal`, and `annotateEvidence`. They send no actor id. An upload or download is built from the stored row, and only after the database accepts the operation. There is no HTTP route.

## Verification

On 30 November 2026, Prisma validation passed, `pnpm test` passed 48 tests, typecheck and lint passed, and `pnpm test:isolation` exited 0. The isolation run showed capture, read, and annotation staying on the granted node, a hidden original until `evidence.read`, an unchanged checksum after a note, revoked capture, and a refused direct audit insert.

## Boundaries that remain

A credential that can assume `bomi_app` can still set the session actor before a trigger reads it. That is the inherited IMPL-002 exception.

An active tenant member can record an evidence permission grant. The protected operation checks the grant. Who is allowed to make that grant is not an approval control. IMPL-005 owns approval enforcement.

The migration role can insert an original without a capture grant. The request role cannot.

No bucket was created. Registration is not proof that the object was stored. No byte verification was run.

This file does not accept the package.
