# BOMI-IMPL-010 acceptance review

**Package:** IMPL-010 — Reporting and Operational Assurance
**Review date:** 1 December 2026
**Review status:** Ready for owner decision, subject to the evidence qualification below
**Implementation status:** Reported complete
**Acceptance status:** Not accepted
**Commit status:** Uncommitted
**Deployment status:** Not deployed

## 1. Review purpose and basis

This review assesses the reported IMPL-010 implementation against its intended scope, operational boundaries, security controls, verification results, and known residual risks.

The review is based on the implementation and verification information supplied for this package. The repository, migration files, application code, test output, and database behaviour have not been independently inspected as part of preparing this document. Accordingly, implementation details and test results below are recorded as reported, not as independently established findings.

This review does not constitute owner acceptance, authorise a commit or push, authorise deployment, or authorise commencement of IMPL-011.

## 2. Package scope

IMPL-010 implements the shared Reporting and Operational Assurance foundation.

Its reported scope includes:

1. Management report records and source citations.
2. Report-kind and citation validation.
3. Exception records and independent exception reviews.
4. Evidence reviews.
5. Investigations and findings.
6. Reporting permissions and scoped grant administration.
7. Database-level controls and row-level security.
8. A server-side management-report preparation function.

The package is cross-industry. It does not implement the Hospitality or Construction industry modules.

## 3. Reported implementation assessment

### 3.1 Management reports

A management report records:

- Report kind.
- Reporting period.
- Organisational node.
- Identities of the source records it cites.

The report does not store a copied source record, balance, or score. Preparing a report does not itself post a journal, move stock, or decide a workflow task.

The reported report kinds are:

- Owner and executive.
- Departmental.
- Sales.
- Expense.
- Inventory.
- Production.
- Workforce.
- Exception monitoring.
- Performance.

A departmental report must cite a department. A workforce report must cite a department, employment, or assignment.

There is no attendance table in this implementation. The review therefore does not treat attendance reporting as an implemented capability.

**Assessment:** The reported design maintains a distinction between a management report and the operational records from which it is prepared. This is an appropriate boundary for a reporting foundation.

### 3.2 Source citations and industry boundaries

The reporting model can name Hospitality and Construction as source modules. A citation to either is refused with:

`that industry module is not recorded`

until the relevant industry module exists.

An audit event can be cited where the actor holds tenant-scoped `audit.read`. Such a citation does not establish that the audit event occurred at the report's organisational node.

**Assessment:** The reported refusal prevents the reporting layer from implying that an unimplemented industry source exists. The audit citation's scope limitation is also important: citation must not be interpreted as proof of node-level occurrence.

### 3.3 Exceptions and operational assurance

The implementation separates:

- Exceptions.
- Exception reviews.
- Evidence reviews.
- Investigations.
- Findings.

The actor who records an exception cannot review that same exception.

An exception review does not alter the original exception or its cited source record.

An evidence review requires both:

- `reporting.review_evidence`
- `evidence.read`

The evidence review does not alter the evidence checksum.

An investigation does not create a workflow decision, financial journal, or stock movement.

**Assessment:** The reported separation preserves the distinction between recording an operational concern, reviewing it, examining evidence, investigating it, and recording a finding. It avoids silently turning an assurance record into an operational transaction or workflow decision.

### 3.4 Permissions and database enforcement

The reporting permission catalogue contains seven permissions, from:

`11111111-1111-4111-8111-111111111148`

through:

`11111111-1111-4111-8111-111111111154`

Grants are stored in `reporting_permission_grants`, following the existing scoped grant-administration pattern.

The request role cannot directly insert the reporting and assurance records.

The reported database-owner insertion path uses `bomi.reporting_record`. The flag is not itself a permission. The trigger still requires the session actor to hold the matching reporting permission and requires a real source record.

The server function `prepareManagementReport` does not send an actor ID. The only reported controller remains `HealthController`; no reporting HTTP controller or live route was added.

**Assessment:** The reported controls preserve the distinction between application permissions and trusted database-owner operations. The database-owner flag remains a residual trust boundary and must not be represented as ordinary request-role authority.

### 3.5 Authority limits and inherited security exception

`authority_limits.enforcement` remains `not_enforced`.

The inherited IMPL-002 session-actor exception also remains: a credential capable of assuming `bomi_app` may still be able to set the session actor.

**Assessment:** These limitations are explicitly recorded and have not been silently represented as resolved by IMPL-010. The session-actor exception remains material to the trustworthiness of actor-attributed operations.

## 4. Database and application artefacts

The reported implementation artefacts are:

| Area | Location |
| --- | --- |
| Database migration | `database/migrations/0010_reporting_assurance.sql` |
| RLS policies | `database/policies/010_reporting_assurance_rls.sql` |
| Server module | `apps/server/src/modules/reporting/` |
| Package implementation record | `docs/implementation/BOMI-IMPL-010.md` |

The reporting-grant administration follow-on is recorded as one sentence in `BOMI-IMPL-005.md`. It does not amend or replace the earlier IMPL-005 acceptance decision.

## 5. Verification assessment

The following commands were reported as exiting successfully on 30 November 2026, with no skipped tests:

| Verification | Reported result |
| --- | --- |
| `pnpm db:validate` | Passed |
| `pnpm test` | 17 suites, 64 tests passed |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed |
| `pnpm test:isolation` | Passed on PostgreSQL 16.16 |

The isolation suite reportedly retained the earlier finance, stock, and Food & Beverage cases and added checks for:

- Reporting citations.
- Invalid and unavailable source refusals.
- Deferred departmental-report constraints.
- Exception review by a different actor.
- Evidence review.
- Investigation behaviour.
- Tenant B isolation.
- Database-owner reporting-flag behaviour.
- Session lifecycle.

The host port `54329` was refused. The Node isolation harness therefore ran inside a container on the database network.

Two earlier diagnostic attempts occurred before the reporting-grant setup was corrected. One was aborted without a result. The other failed with `current transaction is aborted` while inserting the tenant-scoped audit grant. These attempts are superseded by the reported successful isolation run after the correction. They should remain historical diagnostics, not be represented as outstanding failures.

**Verification qualification:** The successful results are reported by the implementation record. The actual command output and test artefacts have not been independently inspected for this review.

## 6. Outstanding residual risks

The following six residuals remain in force. IMPL-010 has not resolved or superseded them.

| # | Residual | Review treatment |
| --- | --- | --- |
| 1 | IMPL-002 session-actor exception | A credential capable of assuming `bomi_app` may set the session actor. Actor attribution remains subject to this inherited trust boundary. |
| 2 | IMPL-006 evidence migration-role insert | The migration-role evidence insertion residual remains open. |
| 3 | IMPL-007 finance posting flag | A trusted database owner can use the internal posting-flag path to insert a balanced journal in the same transaction. |
| 4 | IMPL-008 stock flag | A trusted database owner can use the internal stock-flag path to insert a stock movement in the same transaction. |
| 5 | IMPL-009 movement-cause boundary | A database owner can deliberately set the relevant internal settings and create a matching movement and Food & Beverage operational record in one transaction. The provenance constraints still prevent reuse of an existing movement or mismatched causes. |
| 6 | IMPL-010 reporting flag | A database owner can use `bomi.reporting_record` to insert reporting records in the same transaction. The flag is not a permission; the trigger still checks the session actor's reporting permission and source validity. |

These are not all equivalent risks. The session-actor and evidence migration-role issues are inherited security exceptions. The finance, stock, Food & Beverage, and reporting flags describe trusted database-owner boundaries. They must remain separately classified in the implementation and risk registers.

The requisition quantity rule from IMPL-009 also remains unchanged: an order may be smaller than its requisition, but the aggregate order quantity cannot exceed the requisition quantity.

No residual is deemed closed by this review.

## 7. Scope exclusions and deployment position

The following are not claimed as delivered by IMPL-010:

- Hospitality implementation.
- Construction implementation.
- Attendance records or attendance reporting based on an attendance table.
- A live reporting HTTP route.
- A live object-storage bucket.
- A production database.
- Autonomous AI assurance or automated findings.
- Enforcement of authority limits.

No production infrastructure was provisioned as part of the reported package.

## 8. Repository position

The reported repository position is:

- Branch: `main`.
- HEAD: `1555b6666cb272ddd830161b5da85fd61b8c9371`.
- Local branch: three commits ahead of `origin/main`.
- Working tree: dirty.
- IMPL-010 implementation: uncommitted.
- Push: none.
- Deployment: none.

The acceptance decision, if subsequently made by the owner, must be recorded against the reviewed working tree and its stated HEAD. It must not be represented as acceptance of a new commit.

## 9. Review conclusion

**Review conclusion: Ready for owner decision, with explicit residual-risk acknowledgement and the verification qualification recorded above.**

On the supplied implementation record, IMPL-010 appears to deliver its defined database-level reporting and operational-assurance scope. Its reported separation of reports, source records, exception reviews, evidence reviews, investigations, and findings is consistent with the intended control architecture.

The reported verification is comprehensive for the stated package scope and includes PostgreSQL isolation and session-lifecycle testing. The earlier failed diagnostic attempts were followed by a successful run after correction.

The six residuals remain open and must continue to be disclosed. In particular, the session-actor exception remains material to actor attribution, while the reporting-owner flag remains a trusted database-owner boundary rather than an application permission.

This conclusion is not a claim of independent code audit, production readiness, or complete closure of the inherited security exceptions.

**IMPL-010 remains implemented and not accepted until the owner records an explicit decision.**

## 10. Owner decision record

**Owner decision:** Pending.

The owner may record one of the following:

- Accept IMPL-010 with the six residuals and qualifications above remaining open.
- Withhold acceptance and specify required remediation.

No acceptance is implied by this review.

| Decision field | Value |
| --- | --- |
| Package | IMPL-010 |
| Owner decision | Pending |
| Decision date | Not recorded |
| Accepted against HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |
| Commit authorised | No |
| Push authorised | No |
| Deployment authorised | No |
| IMPL-011 authorised | No |

**End of review.**

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 1 December 2026 |
| Basis | This review, with all six residuals remaining open |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Section 10 is the review as it was written. The owner decision recorded here is acceptance. The six residuals in section 6 remain open. The verification qualification in section 5 remains. Acceptance applies to the reviewed implementation and this working tree. It does not commit this record, push it, or deploy it. The owner separately authorised IMPL-011.
