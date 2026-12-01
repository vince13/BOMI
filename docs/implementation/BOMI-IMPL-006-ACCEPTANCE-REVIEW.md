# BOMI-IMPL-006 acceptance review

Date: 30 November 2026. Status: **review only. The owner accepted the package afterwards. This review text is unchanged.**

Reviewed the working tree on `main` at HEAD `0ccbf695475f446ef5302f502b4a086612ede802`, including the uncommitted corrections to the isolation script and this package's notes. The approved specification is `BOMI-IMPL-006.md`, including the owner's Option 2 decision: `evidence.read` is required for every original read, including the registering actor.

## Specification checklist

| Requirement | Result | Where it is enforced |
| --- | --- | --- |
| Register an original at one organisational node | Met | `bomi.protect_evidence_original` requires a scope in the session tenant and `evidence.capture` at that node |
| The original stays unchanged | Met | The same function rejects every UPDATE and DELETE. `bomi_app` has no UPDATE or DELETE grant |
| Every read requires `evidence.read` at that exact node, including the registering actor | Met | `evidence_objects_select` has no `created_by` alternative |
| A note is a separate row and requires `evidence.annotate` | Met | `evidence_annotations` and `bomi.reject_unauthorised_annotation` |
| Reading a note requires the same `evidence.read` and cannot reveal the original without it | Met | `evidence_annotations_select` |
| A missing original and a missing annotation grant share one refusal | Met | Both paths raise `evidence annotation is not granted` (`42501`) |
| Registration does not depend on reading the new row | Met | `registerEvidenceOriginal` inserts without `RETURNING`. An empty following SELECT still returns success and does not sign a URL |
| An upload or download is built only from a stored row the session can read | Met | Presign uses `tenant_id` and `object_key` from that SELECT |
| `evidence.capture`, `evidence.read`, and `evidence.annotate` stay distinct | Met | The hold function matches one catalogue code. Capture does not satisfy read or annotate |
| Revocation hides a later read | Met | Isolation updates the grant to `revoked` and the following SELECT count is 0 |
| Suspending membership hides the original; restoring membership shows it again | Met | The policy calls `bomi.is_active_member`. The isolation case suspends, sees 0, restores, and sees the row while the grant is still active |
| Another tenant sees nothing | Met | Tenant B's evidence count is 0 |
| Another node is not covered by a business grant | Met | Capture on one business fails for another business and for a location |
| Another member without the grant sees nothing | Met | The second member's SELECT count is 0 |
| Audit actor is the session, and the request role cannot rewrite history | Met | `bomi.append_audit_event` reads the session actor. Direct insert, update, and delete are refused |
| No HTTP route | Met | `AppModule` registers only `HealthController` |

## Defects found in this review

No specification mismatch remained in the reviewed SQL, server path, or tests.

The creator-read exception found by the earlier verification was already removed before this review. The annotation function already uses one refusal for a missing original and a missing annotation grant. This review did not need a further code change.

## Test evidence

Commands run on 30 November 2026 against this working tree. No test was skipped.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | Exit 0. Prisma schema valid |
| `pnpm test` | Exit 0. 12 suites, 51 tests |
| `pnpm typecheck` | Exit 0 |
| `pnpm lint` | Exit 0 |
| `pnpm test:isolation` | Exit 0. PostgreSQL 16.16. Session lifecycle passed |

The unit file `evidence-access.spec.ts` covers a refused registration that does not presign, a successful registration that signs the stored key, a registrar the SELECT cannot see who receives success and no URL, a hidden open, and an annotation insert that sends no actor.

The isolation section ending in `passed: evidence access follows the catalogue and originals stay unchanged` covers the registering actor without `evidence.read`, the same actor with the grant, revocation, the annotation that stays hidden, the unchanged checksum, and the cross-node refusals. A later case covers suspension and restoration. Tenant B and the other tenant member are separate cases in the same run.

The same five commands were run again on 30 November 2026 after the IMPL-004 department-update cases were added to the isolation script. Each exited 0. Unit tests remained 12 suites and 51 tests. Isolation again passed on PostgreSQL 16.16, including session lifecycle. No test was skipped.

## Residual risks

These are boundaries of the approved package. They are not open defects.

- No bucket was created. A row in `evidence_objects` does not prove that bytes exist or that they match `checksum_sha256`.
- A credential that can assume `bomi_app` can still set the session actor before a trigger reads it. That is the inherited IMPL-002 exception. This package sends no actor field and overwrites `created_by` from the session. It does not close that credential path.
- Any active member can insert an evidence permission grant, including one for themselves. The read and capture checks use the stored grant. Who may create the grant belongs to IMPL-005.
- The migration role can insert an original without a capture grant. The request role cannot.

## Recommendation

**Ready for the owner's acceptance decision.**

The implementation matches the approved specification and Option 2. This review does not accept the package.

## Owner acceptance

On 30 November 2026 the project owner accepted BOMI-IMPL-006. The review above stays as written.

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This review, including Option 2 |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Conditions carried forward:

1. The inherited IMPL-002 session-actor exception stays open.
2. Registration is not stored bytes, and no bucket or checksum comparison was created.
3. Grant administration stays in IMPL-005.
4. The migration role can insert an original without a capture grant. The request role cannot.

Acceptance does not commit this record, push it, create a bucket, or authorise IMPL-005.
