# BOMI-IMPL-012

Status: **ACCEPTED AND CLOSED BY PROJECT OWNER.**

The owner authorised this package on 1 December 2026 after accepting IMPL-011. The owner accepted and closed it on 2 December 2026 on the evidence in `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`, with F1, F2 and F3 resolved and all eight residuals remaining open. Acceptance does not commit, push, deploy, or authorise a live or shared migration. IMPL-013 is authorised to proceed subject to its approved scope and implementation controls; it is not started by this record.

Name: Hospitality module.

## Implementation record

The migration is `database/migrations/0012_hospitality.sql`. Policies are `database/policies/012_hospitality_rls.sql`.

This package records a room category, a physical room, a guest display name, a reservation, a cancellation, a room block, a block release, check-in, check-out, a stay settlement, a housekeeping observation, a maintenance observation, a guest request or complaint, and a link from a reservation to an existing food order. It does not add a screen. It does not create a kitchen, a recipe, a menu, or a food order. Construction is not built. A named hotel, a rate plan, an external booking channel, and a refund outside the shared ledger are not in this migration.

A room category is not a physical room. A physical room has a number and an occupancy. It has no status column. Housekeeping, a block, and maintenance are later rows. A later observation does not rewrite an earlier one.

A reservation names one room, one guest, an arrival date, and a departure date. The departure date is the first date the room is free. The quoted amount and currency are stored on the reservation and cannot be updated. A second reservation that overlaps the same room is refused, including a reservation that overlaps an unreleased block or an outage. A cancelled reservation remains, and its dates can be reserved again. Cancellation does not post a journal. A checked-in reservation is closed by departure, not by cancellation. Overbooking is not a setting.

Check-in and check-out are separate rows. Neither posts a journal and neither changes the reservation. `bomi.settle_hospitality_stay` is the only request-role settlement path. It requires `hospitality.record_stay` and posts one journal through `bomi.record_posted_journal`. The debit total must equal the quoted amount and the currency must be the reservation currency. A mismatch rolls the journal back. One departure has one settlement. The settlement does not move stock and does not create a food row.

`bomi.record_hospitality_outage` records maintenance that takes a room out of sale and inserts the matching room block. A direct insert of that maintenance kind is refused. `bomi.release_hospitality_outage` releases the block and records the return to service. It does not delete the block. A maintenance request that does not block sale can be inserted directly and may cite a shared asset at the same node. It does not create the asset.

A service link cites an existing food order. The insert calls `bomi.current_actor_may_cross_module('hospitality', 'food_and_beverage', 'write', scope)` on this table. It does not change the food order. Inventory and finance stay on their own permissions. They are not `module_access_grants` targets.

A guest row stores a display name. It does not store an email address, a phone number, an identity document, or a payment card. A request or a complaint is another row. It does not decide a workflow task.

The request role has no insert privilege on stay settlements. Update and delete are refused for every role. A database owner can set `bomi.hospitality_record` and insert a settlement, an outage, or a block in that transaction. The flag is not a hospitality permission. A settlement still has to match the quoted amount and a journal from that same transaction. A block still cannot overlap a live reservation.

Correction (2 December 2026): the flag is a custom USERSET GUC settable by any session, including `bomi_app`. Before the F1 remediation it was usable by the request role; after Option A′ it is inert for that role. The current characterisation is in the correction note under "Boundaries that remain".

Reporting and an analysis can cite a hospitality room, reservation, stay, or maintenance row when the actor holds `hospitality.read`. A citation of construction is still refused with `that industry module is not recorded`. A sales report may cite a hospitality reservation. The citation does not post a journal.

Permissions are `hospitality.read`, `hospitality.manage_rooms`, `hospitality.record_reservation`, `hospitality.record_stay`, `hospitality.record_housekeeping`, `hospitality.record_maintenance`, and `hospitality.record_guest`. One permission does not imply another. The earlier catalogue code `hospitality.manage_accommodation` remains the IMPL-003 name and does not grant these operations. Grants are rows in `hospitality_permission_grants`. Who may write them remains `access.manage_grants` at that same node. The actor cannot grant themselves.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required.

The server function `settleHospitalityStay` sends no actor id. There is no HTTP route.

## Verification

Local run on 1 December 2026. The package is not accepted.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | exit 0 |
| `pnpm typecheck` | exit 0, eight workspace projects |
| `pnpm lint` | exit 0 |
| `pnpm test` | 19 suites, 66 tests, none skipped |
| `pnpm test:isolation` | PostgreSQL 16.16. `session lifecycle: passed`. `tenant isolation: passed` |

No production SQL was run. No live route, bucket, provider, or database was created.

Two defects were found by that run and corrected before this record was written.

1. `bomi.enforce_hospitality_write` tested `TG_TABLE_NAME = 'hospitality_maintenance' AND NEW.asset_id IS NOT NULL` as one condition. PostgreSQL resolves `NEW.asset_id` while initialising the condition, so the leading table test did not protect the fourteen tables that have no `asset_id` column. Every request-role insert that passed the permission check failed with `record "new" has no field "asset_id"` at the first room category. The table test is now a separate statement. That pattern occurs once in the twelve migrations.
2. The migration-role settlement case reused the journal of the first settlement. `hospitality_stay_settlements` has `UNIQUE (tenant_id, journal_id)`, so the insert was refused on the unique key before the deferred reservation match could run and the assertion could not observe the rule it named. The case now cites the finance journal whose debits are 100 against a reservation that quotes 80, so `bomi.enforce_hospitality_settlement` is the refusal.

The isolation run covers a reservation without `hospitality.record_reservation`, a self-grant, a guest with a display name and no email, phone, passport, government id, or card number, a room with no status column, an overlapping reservation, a room above its occupancy, a reservation on a blocked room, a reservation during an outage, a direct outage, a second check-in, a cancellation after check-in, a settlement below the quote, a second settlement of the same stay, a food link without a cross-module grant and then with it, a direct settlement insert, a rewritten quote, a direct reference call, a citation of a hospitality reservation in a sales report that posts no journal, a construction citation that is refused, the migration-role flag with the reservation match still applied, `authority_limits.enforcement` unchanged, Tenant B seeing no rooms, and a member without `hospitality.read` seeing no rooms.

## Review reconciliation

The authoritative design-observation count is **nine**, enumerated in `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md` section 4, items 1–9. The earlier completion report's "ten" was a counting error; no observation was added, removed, merged, reclassified or invented. F3 is resolved by this recount. The F2 flag characterisation is corrected by the dated note under "Boundaries that remain".

## Boundaries that remain

The IMPL-002 session-actor exception remains. The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 database-owner posting-flag residual remains. The IMPL-008 stock-flag residual remains. The IMPL-009 movement-cause residual remains. The IMPL-010 reporting-flag residual remains. The IMPL-011 `bomi.ai_record` residual remains. This package does not close them.

This package adds an eighth residual of the same class. `bomi.hospitality_record` is a database-owner flag. It is not a hospitality permission.

A database owner who sets `bomi.hospitality_record` and the session actor can insert the corresponding hospitality row in that transaction. The flag alone does not. The request role cannot insert a settlement directly. Disabling triggers is a superuser maintenance action. It is not an application path.

Correction — 2 December 2026 (F2).

The two paragraphs above describe `bomi.hospitality_record` as a "database-owner flag" and state that "the flag alone does not" authorise a request-role write. As a description of the mechanism before the F1 remediation, that was inaccurate. The focused review demonstrated that the flag is a custom USERSET GUC that any session, including `bomi_app`, can set (P1), and that before remediation a request-role session with the flag set could insert cross-node maintenance, a room block, a block release, and a row at an inactive-module node (P3, P6b, P7b, P8b). The flag was not owner-bound.

The current, post-remediation position is:

1. The flag remains settable by any session, including `bomi_app`. Option A′ did not and cannot remove or restrict the GUC. The request role's ability to set it is unchanged; its effect for that role is inert, not forbidden.
2. For `bomi_app` the flag is inert. `bomi.enforce_hospitality_write()` honours it only when `current_user <> 'bomi_app'` (`0012:509–510`). A direct request-role insert, with or without the flag, therefore takes the full tenant, scope, module, permission, node and reference sequence (`0012:542` onward). The harness pins the refusal for the three insertable flag tables and the direct-outage kind gate; the settlement gate is covered under a fresh owner connection, while a direct request-role settlement is refused by privilege before the trigger.
3. The trusted helper path is the three `SECURITY DEFINER` functions `bomi.record_hospitality_outage`, `bomi.release_hospitality_outage` and `bomi.settle_hospitality_stay` (`0012:789`, `:859`, `:907`). Their effective `current_user` is the function owner, so the trigger honours the flag while they insert. Each performs its own membership, module-activation, permission and node/reference checks before setting the flag and clears it before returning.
4. A trusted non-request session — a database owner or provisioning role whose effective `current_user` is not `bomi_app` — can still set the flag and insert the corresponding block, outage or settlement without the node and activation checks that bind the request role. That retained trusted-owner capability is the open eighth residual. This correction does not close, renumber, downgrade or reclassify it, and does not claim the capability was eliminated.

The earlier paragraphs are left as written for history; this note is the current characterisation. F2 is resolved by this correction.

No live route, bucket, provider, or production database was created. This package is accepted and closed with the eight residuals still open. IMPL-013 is authorised to proceed subject to its approved scope; it has not been started by this record.

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED AND CLOSED BY PROJECT OWNER |
| Acceptance date | 2 December 2026 |
| Basis | This record, the focused review, the F1 remediation and self-review, and the F2/F3 resolution report |
| Findings resolved | F1 (Option A′), F2 (flag characterisation), F3 (nine observations) |
| Residuals | All eight remain open |
| Repository HEAD | `d9ff3cca18b64da927fc34acd47e81522404fccb` |

Acceptance applies to the reviewed working tree and this HEAD. It does not commit, push, deploy, or approve a live or shared migration. IMPL-013 is authorised to proceed subject to its approved scope; it is not started by this record.
