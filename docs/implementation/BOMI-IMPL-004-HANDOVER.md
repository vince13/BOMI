# BOMI-IMPL-004 handover

Date: 30 November 2026. Status: **handover used for implementation. The record is `BOMI-IMPL-004.md`. Acceptance remains with the owner.**

BOMI-IMPL-006 is implemented and is not accepted. The owner required `evidence.read` for every original read, including the registering actor. On 30 November 2026 the owner also decided that `workforce.read` and `workforce.manage_structure` stay separate: updating an existing department requires both at that exact node, and inserting a department still requires `workforce.manage_structure`. The requirements below are unchanged.

Package number IMPL-004 stays IMPL-004. It runs after IMPL-006 and before IMPL-005.

## Purpose

Add the workforce domain to the tenant that IMPL-003 already organised. A person can belong to the shared structure and to an industry structure. The login account is not copied and is not an employment record.

## Keep the IMPL-003 distinction

`organisational_memberships` links a login to an organisational node. It is not employment, a department, a team, or a position.

IMPL-004 adds employment and workforce assignment beside that link. It does not redefine the membership table as a staff record.

`user_accounts` remains the login identity from IMPL-001 and IMPL-002.

## In scope

- Departments in a tenant, including a hierarchy of departments.
- Teams, and membership of a person in a team.
- Positions and the organisational responsibility attached to a position.
- Employment records and employment status.
- Assignment of an employed person to a legal entity, business, brand, branch, or location, and to a department, team, or position.
- The link from an employment record to a login, when the person has one. A person can be employed without a login. A login can exist without employment.
- History of these changes.
- Tenant isolation for every new table, using the IMPL-002 session.
- Use of the IMPL-003 permission catalogue for any new workforce duties. The request role does not gain a way to edit the catalogue or the separation-of-duties rules.
- Use of the IMPL-006 audit trigger for workforce changes, and IMPL-006 evidence registration when a workforce event needs an original. Do not create a second audit table or a second evidence store.

One person may be assigned in more than one industry structure. The model must not store a single industry as the person’s only classification.

## Out of scope

- Workflow, tasks, approval routing, and separation-of-duties enforcement. Those are IMPL-005.
- Investigations, management reports, and assurance opinions. Those are IMPL-010.
- Projects and construction site operations. Those are IMPL-013.
- Industry screens.
- Changing `evidence_objects` so that registration proves stored bytes.
- Live Supabase, a storage bucket, production data, and an HTTP route, unless the owner authorises them separately.

## Dependencies

IMPL-003 must remain the source of tenants, nodes, and the permission catalogue.

IMPL-006 must remain the source of original evidence and append-only audit. Workforce inserts and updates should call the existing change trigger, so the actor comes from the session. A workforce original should be an `evidence_objects` registration at a node, with an annotation kept separate. IMPL-004 should not bypass `evidence.capture`, `evidence.read`, `evidence.annotate`, or `audit.read`.

If the owner has not settled the IMPL-006 creator-read decision, IMPL-004 should not invent a second read rule for workforce evidence.

## Audit and evidence

Each workforce insert and update writes one `audit_events` row through the existing trigger. The payload includes the new row. The request role cannot update or delete that history.

A supporting document is registered through IMPL-006. The employment row stores the evidence id. It does not copy the object key or the checksum into a private file table.

## Isolation and permission tests required before acceptance

- A member reads and writes workforce rows only in the selected tenant.
- A supplied tenant id, a join, and a second connection do not reveal the other tenant.
- Suspending the membership removes workforce visibility on the next session.
- The audit actor is the session actor when the employment row names a different person.
- The request role cannot update or delete the audit row.
- A department grant or assignment does not by itself grant `evidence.read` or a cross-module operation.
- An employment record is not created by inserting only an `organisational_memberships` row.
- A login is not created by inserting only an employment row.
- Catalogue insert, update, and delete still fail for the request role.

## Acceptance criteria

- The schema can represent a department tree, a team, a position, an employment status, and an assignment to an IMPL-003 node.
- The same person can be assigned in more than one part of the organisation without a second login.
- `user_accounts` and `organisational_memberships` keep their current meanings.
- Changes are append-only in `audit_events`.
- Evidence, when used, is an IMPL-006 original.
- The isolation cases above have been run and their results recorded.
- No approval engine and no assurance workflow are included.

## Start condition

Coding starts only when the owner says to proceed with IMPL-004. This handover is not that instruction.
