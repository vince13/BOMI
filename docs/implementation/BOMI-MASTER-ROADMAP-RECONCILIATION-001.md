# BOMI-MASTER-ROADMAP-RECONCILIATION-001

Status: **not adopted**. On 30 November 2026 the owner kept the approved P20 and P21 stage order. The concurrent implementation sequence in this file is not the roadmap. A later decision the same day, DEC-024, requires concurrent architectural design and sequential implementation. That is not the concurrent build proposed below. The register is `implementation-register.md`. This file remains the investigation record.

Date: 30 November 2026. Investigation only. No application code, schema, infrastructure, or remote was changed.

Sources read for this report:

- `docs/implementation/phase-register.md`
- `docs/implementation/approval-register.md`
- `docs/implementation/BOMI-IMPL-001.md` and the IMPL-001 session, verification, and closure reports
- `docs/implementation/BOMI-IMPL-002.md` and `docs/implementation/BOMI-IMPL-002-final-closure-report.md`
- `docs/product/README.md`, section “Product boundary for this repository”
- `docs/domains/industry-modules.md`
- `docs/architecture/system-context.md`
- `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md`
- `docs/project-history/BOMI_PROJECT_HISTORY_RECONSTRUCTION.md`
- `docs/project-history/BOMI_REQUIREMENTS_TRACEABILITY.md`
- `README.md`
- P20 and P21 in `docs/project-history/source/3. P16b EXT to P21 plus master prompt - Nwosu - Management Services Platform.pdf`, including “3. Implementation stages”, “4. Priority classification”, “5. D Sams Oven & Table implementation plan”, “10. P21 delivery milestones”, and the master execution instruction section “9. IMPLEMENTATION SEQUENCE”

## Acceptance status that this report relies on

| Package | Record | Status |
| --- | --- | --- |
| BOMI-IMPL-001 | `docs/implementation/approval-register.md`, row dated 30 November 2026; `docs/implementation/BOMI-IMPL-001.md` | **Accepted**, with the hosted-CI exception recorded on that row |
| BOMI-IMPL-002 | `docs/implementation/BOMI-IMPL-002.md`; `docs/implementation/approval-register.md` | **Accepted 30 November 2026**, after this investigation was drafted. The roadmap below is still a proposal |

No package after IMPL-002 is defined in the repository.

---

## Deliverable 1 — Existing implementation sequence

The repository does not contain a master implementation register beyond two packages and a short forward note. The sequence an engineer would actually follow from the files is:

| Order | Identifier | Name | Scope as written | Dependencies | Status | Industry relationship |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BOMI-IMPL-001 | Project reconstruction and engineering foundation | Monorepo, PWA shell, NestJS health, six foundation tables, RLS, R2 adapter, CI workflow, planning registers. Excludes industry modules and AI. `docs/implementation/BOMI-IMPL-001.md` | P00–P21 as baseline | Accepted 30 November 2026 | None of the three modules. `docs/domains/industry-modules.md` says all three are not started |
| 2 | BOMI-IMPL-002 | Identity, authentication and database session security | HS256 verification, subject mapping, one `bomi_app` transaction, selected-tenant setting. No Supabase project and no HTTP login route. `docs/implementation/BOMI-IMPL-002.md` | IMPL-001 | Accepted 30 November 2026, after this investigation was drafted | None. Shared session boundary only |
| Next, unnamed | — | Food & Beverage, after the tenant path | `docs/implementation/BOMI-IMPL-001-session-report.md`, section 20: “Food & Beverage still waits until this tenant path is in place.” | IMPL-002, by that sentence | Not defined as a package | Names only Food & Beverage |
| Deferred by the product note | — | Hospitality and Construction | `docs/product/README.md`: “Construction is an approved blueprint. It is not in the first implementation wave. Hospitality is approved and also waits.” | After the F&B pilot, by that wording | Not defined as packages | Explicitly outside the first wave |

The same product note says the first client-usable release is “the Food & Beverage pilot: configuration, procurement, inventory, bakery production, restaurant sales, dispatch, cash, evidence, and an owner view.”

The code matches that narrow sequence. `apps/server/src` contains health, tenant authorisation, JWT verification, the database session, and the R2 adapter. There is no hospitality, construction, food-and-beverage, workforce, finance, procurement, inventory, workflow, or AI module. `packages/` holds permissions, contracts, validation, design-system, and configuration. `database/` has the six foundation tables only.

The master execution instruction, in the same PDF, gave examples rather than a closed list: IMPL-001 multi-tenant foundation, IMPL-002 identity and access, IMPL-003 organisation and workforce, IMPL-004 workflow and approval, IMPL-005 evidence and audit. The repository used IMPL-001 for the whole engineering foundation and IMPL-002 for the token-to-session path. It did not adopt IMPL-003 onward.

`README.md` still describes the repository as package IMPL-001 only.

## Deliverable 2 — P00–P21 to implementation traceability

P00–P21 remain the planning baseline. `docs/implementation/phase-register.md` lists them and says not to create P22.

| Phase | What it requires | Where it must be built | Current destination |
| --- | --- | --- | --- |
| P00 Constitution | Client-owned business, three divisions, delegated authority | Shared rules. Not an industry module | Documented in `docs/constitution/README.md`. No further package |
| P01 Institutional blueprint | Management institution, not a single-client app | Shared | History reconstruction only |
| P02 Commercial framework | Client spend distinct from BOMI’s fee; technology can be bought alone | Shared commercial configuration, later | Approved 29 November 2026. Not implemented. No package |
| P03 Universal methodology | One management method across industries | Shared workflow and assurance | No package |
| P04 Universal core | Core, industry modules, AI, integrations as four layers | Shared core first; modules extend it | Architecture documented. Core engines not built |
| P05 Organisation and workforce | People, roles, departments, assignments. A login is not an employment record | Shared. All three industries use it | `user_accounts` exists and has no employment columns. Workforce is not built. No package |
| P06 Workflow and control | One workflow engine. Escalation does not silently approve | Shared | No package |
| P07 Financial integrity | Double-entry. Invoice is not a payment. Budget, commitment, and actual stay distinct | Shared ledger. Industries post into it | No package |
| P08 Evidence, audit, assurance | Evidence, verification, audit, and investigation are different records | Shared. R2 is the object store | Metadata table and presign adapter exist. Verification workflow is not built |
| P09 Hospitality | Accommodation operations: reservations, rooms, front desk, housekeeping, maintenance | Hospitality module on the core. A hotel kitchen uses P11, not a second food engine | Blueprint approved. No implementation package |
| P10 Construction | Projects, WBS, BOQ, site cost, quality, HSE, variations, handover | Construction module on the core | Approved 29 November 2026. Register says implementation is a later package. No package exists |
| P11 Food & Beverage | Restaurants, bakeries, cafés, kitchens, production, distribution. D Sams is the first deployment, not the module owner | F&B module, then a client configuration | Blueprint approved. No module package. D Sams is not configured |
| P12 Reporting and AI | Reports trace to records. AI is evidence-linked and cannot take consequential decisions | Shared reporting after transactional data. AI after permissions and evidence | Explicitly not in IMPL-001 or IMPL-002 |
| P13 Security and governance | Tenant isolation, backend enforcement, separation of duties | Continuous, starting in the foundation | RLS and session checks exist. Duty separation is not built |
| P14 System architecture | Modular monolith, one NestJS process | Shared | Documented in `docs/architecture/system-context.md`. Diagram has no industry modules yet, by that file’s own statement |
| P15 Product requirements | The operating product described across P05–P12 | Split across the packages below | Not assigned beyond the product note’s F&B-first release |
| P16 UX/UI | Installable PWA, mobile operations, desktop management | Shared design system, then each module’s screens | Shell and manifest only |
| P17 Database | Tenant-owned relational model, RLS | Shared schema, extended per package | Six tables only |
| P18 API and integrations | Versioned contracts. Adapters for payments, POS, CCTV, and the rest. No live connection without approval | Shared integration boundary. Industry adapters come with each module | OpenAPI health only. No live adapter |
| P19 Repository | Monorepo boundaries. D Sams configuration stays out of reusable modules | Repository shape | Foundation matches the top-level apps and packages. Domain module trees are absent |
| P20 Roadmap | Stages 0–7 and priorities P0–P6, quoted below | This reconciliation | Technology direction revised 29 November 2026. The stage order was not rewritten |
| P21 Engineering and QA | Work packages, tests, review, and release gates. First code is P21-WP01. Next work follows P20 | Every IMPL package | IMPL-001 is the foundation. Later milestones M6–M9 are not packaged |

### What P20 actually sequences

P20, section “3. Implementation stages”, in the third source PDF:

| P20 stage | Content | Exit |
| --- | --- | --- |
| 0 | Engineering foundation | A controlled change can be built and tested |
| 1 | Multi-tenant platform: tenant, organisation, identity, roles, audit, evidence storage | Two test tenants cannot read each other |
| 2 | Universal Management Core: workforce, tasks, workflow, approvals, documents, evidence, basic dashboards | An organisation can run a traced workflow |
| 3 | Finance, procurement, inventory | A procurement-to-payment and a stock movement can be reconciled |
| 4 | Food & Beverage module, validated on D Sams workflows | Bakery and restaurant workflows reconcile |
| 5 | Management reporting and operational assurance | A manager can trace a report to records |
| 6 | AI, only after records and permissions are reliable | AI cannot execute prohibited decisions |
| 7 | Hospitality, and Construction subject to P10 approval | A second client can be configured without hardcoding the first |

P20 section “4. Priority classification” says the same thing in shorter form: P0 foundation, P1 core operations, P2 business controls, P3 F&B as the first industry deployment, P4 reporting, P5 AI and integrations, P6 Hospitality and Construction as “industry expansion”. The classification “does not remove requirements from the approved product scope. It determines the sequence.”

P21 section “10. P21 delivery milestones” repeats that order as M0–M5 foundation and tenant, M6 core domains, M7 finance, procurement and inventory, M8 F&B, M9 pilot readiness. It has no Hospitality or Construction milestone. Section “11. First implementation gate” says the first code excludes full finance, full inventory, F&B screens, AI, production integrations, live data, and unapproved construction.

The master execution instruction section “9. IMPLEMENTATION SEQUENCE” copies P20 as Stages 0–8 and says Construction is implemented “only after explicit P10 approval.”

The 29 November 2026 directive, recorded in the phase register and DEC-005, approves P10 and withdraws the statement that Construction could not be treated as approved. It does not rewrite P20’s stage numbers. It also does not say that Hospitality and Construction wait until an F&B pilot has succeeded.

## Deliverable 3 — Discrepancy register

| ID | Existing instruction | Approved planning | Discrepancy | If left unresolved | Correction | References |
| --- | --- | --- | --- | --- | --- | --- |
| RD-001 | Only IMPL-001 and IMPL-002 exist. The next sentence names Food & Beverage alone | P20 Stages 2 and 3 are the Universal Core and the finance, procurement, and inventory layer, before any industry module | The forward pointer skips the shared engines and points at one industry | The next package would either be too large or would build F&B on unfinished shared services | Define the shared packages before any industry package. Do not open an F&B package as IMPL-003 | Session report section 20; P20 Stage 2 and Stage 3 |
| RD-002 | Product note: Construction is not in the first implementation wave; Hospitality waits | P09 and P10 are approved blueprints. P20 Stage 7 was written while P10 was unapproved and placed both modules after the F&B pilot | Approval is recorded, but delivery still treats two industries as expansion after one pilot | The programme reads as an F&B product with two later additions | Keep one core. After the shared gate, schedule three industry workstreams. Do not require one module to finish before the others start | `docs/product/README.md`; phase register P09–P11; P20 Stage 7 and priority P6 |
| RD-003 | P21-M8 is only F&B. Construction in the first-code gate is “unapproved construction functionality” | P10 is approved. The prohibition was on building it before approval, not on building it after the core | The engineering milestones were not updated when P10 was approved | Construction has an approval and no milestone | Add implementation milestones for Hospitality and Construction beside F&B, after the shared gate. Do not renumber P21 and do not create P22 | P21 sections 10 and 11; phase register note under the table |
| RD-004 | IMPL-002 is the whole of “identity”, and the session report treats the tenant path as the gate to F&B | P20 Stage 1 also includes legal entities, brands, branches, locations, roles, and the audit and evidence foundation | Identity and tenant isolation are in place. Organisation hierarchy and a permission catalogue are not | Industry modules would invent their own organisation and role models | IMPL-003 is that missing shared slice, not an industry module | IMPL-002 package file; P20 Stage 1 deliverables; DEC-005 and the `user_accounts` comment in the migration |
| RD-005 | D Sams is described as the first F&B pilot inside the product boundary | P11 and P20 section 5: D Sams is a client configuration and the first validation environment, not the architecture | The pilot scope and the product scope are written in the same paragraph | D Sams recipes, departments, and prices drift into the F&B module | A later deployment package configures D Sams. The F&B package stays reusable | `docs/product/README.md`; P20 section 5; P19 section 22 in the same PDF; DEC-006 |
| RD-006 | AI is correctly absent | P12 and P20 Stage 6 | No discrepancy of order. There is no package, which is correct until data and permissions exist | Building AI early would give it authority the specification forbids | Keep AI after evidence, permissions, and at least one module producing records | `docs/architecture/system-context.md`; DEC-012 |
| RD-007 | Security tests exist for RLS and the session. There is no standing rule that every later package repeats them | P21 requires tenant, permission, financial, inventory, evidence, and security tests as acceptance conditions | QA is real for the foundation and unspecified afterwards | A later package can pass review without isolation evidence | Each proposed package below carries the P21 tests that match its risk. QA is not a final package | P21 sections 7 and 10 |
| RD-008 | Production is correctly unprovisioned. Live Supabase is also unbuilt, with no recorded point at which a non-production project may be created | P20 Stage 0 separates environments. The 29 November directive approves Supabase and forbids provisioning it inside IMPL-001 | The provider is approved and the first safe moment to connect it is not written down | A later package either keeps using a local substitute forever or creates a project inside a feature package | A separate owner gate for a staging project, after IMPL-002 is accepted, before a live login or any client data | Approval register; IMPL-002 package file; `docs/operations/environments.md` |
| RD-009 | `README.md` still says the repository is IMPL-001 and that isolation depends on Docker Compose. The approval register’s IMPL-001 row still says hosted Actions were not run | Later sessions ran isolation without Compose and Actions later succeeded on `08862138` | Status documents have drifted. This investigation does not rewrite accepted records | A reader follows the wrong next step and the wrong local command | After this proposal is approved, update the living documents listed in Deliverable 5. Leave the historical IMPL-001 reports as history | `README.md`; approval register; IMPL-001 closure report section “Owner acceptance” |

## Deliverable 4 — Proposed master implementation roadmap

This sequence keeps P20’s rule that industry modules reuse the core. It changes P20’s Stage 7 timing because P10 is now approved and because Hospitality, Construction, and Food & Beverage do not depend on each other once the shared engines exist. It does not start those modules before the engines exist. D Sams remains the first live F&B validation, not the owner of the module and not a gate on the other two workstreams.

### Shared core, in order

These are sequential. An industry package does not start implementation until the shared gate at the end of this list.

| ID | Name | Objective and boundary | Depends on |
| --- | --- | --- | --- |
| BOMI-IMPL-001 | Engineering foundation | Done. Repository, bootstrap, RLS foundation, evidence metadata, R2 adapter, CI, planning records | P00–P21. Accepted |
| BOMI-IMPL-002 | Identity and database session | Done in code. Verify the token, map the subject, open one tenant-scoped transaction. Not a login screen and not a Supabase project | IMPL-001. Accepted 30 November 2026 |
| BOMI-IMPL-003 | Organisation and authority | Legal entities, businesses, brands, branches, locations, and a permission catalogue with separation-of-duties hooks. No industry screens. No employment records on `user_accounts` | Owner acceptance of IMPL-002 |
| BOMI-IMPL-004 | Workforce | People at work, assignments, departments, teams. Shared by all three industries | IMPL-003 |
| BOMI-IMPL-005 | Workflow and approvals | One engine. Tasks, routing, delegation, escalation that does not silently approve | IMPL-004 |
| BOMI-IMPL-006 | Evidence and audit completion | Verification distinct from upload, audit distinct from investigation, private object access after authorisation. Creating a bucket remains an owner gate | IMPL-002. Can proceed beside IMPL-004. Duty-based review waits for IMPL-005 |
| BOMI-IMPL-007 | Financial integrity | Ledger, dimensions, budget, commitment, actual. An invoice is not a payment | IMPL-003 and IMPL-005 |
| BOMI-IMPL-008 | Procurement and inventory | Requisition through receipt and invoice match. Locations, movements, counts, adjustments | IMPL-006 and IMPL-007 |

**Shared gate.** IMPL-003 through IMPL-008 have accepted contracts for organisation, workforce, workflow, money, stock, and evidence. Industry modules call those contracts. They do not create a second ledger, stock book, or workflow engine.

IMPL-006 may be built beside IMPL-004 and IMPL-005. IMPL-007 does not wait for IMPL-006’s bucket to exist, but it does wait for the audit model. IMPL-008 waits for both finance and evidence. That is the only overlap inside the core. Everything else in the core is sequential because each row stores or authorises the row below it.

### Three industry workstreams, then parallel

After the shared gate, these three do not wait for each other.

| ID | Workstream | Objective and boundary | Depends on |
| --- | --- | --- | --- |
| BOMI-IMPL-009 | Hospitality | P09 accommodation operations: reservations, rooms, front desk, housekeeping, maintenance. Food service is not reimplemented here | Shared gate |
| BOMI-IMPL-010 | Construction | P10 project and site operations: project, WBS, quantities, site cost, quality, HSE, progress, variations, handover. P10 approval is already recorded, so the old “wait for P10” gate is closed | Shared gate |
| BOMI-IMPL-011 | Food & Beverage | P11 reusable production and service: products, recipes, bakery batches, restaurant orders, kitchen tickets, yield, waste, dispatch. No D Sams names, prices, or recipes in this package | Shared gate |

### Cross-workstream integration

| ID | Name | Objective | Depends on |
| --- | --- | --- | --- |
| BOMI-IMPL-012 | Multi-module tenancy | Prove one tenant can enable more than one module, including a hotel with a kitchen, without duplicating stock, workforce, or the ledger. Construction joins the same test when its first slice exists | The first vertical slice of at least two modules. Not the completion of all three |

### Reporting, AI, and the first deployment

| ID | Name | Objective | Depends on |
| --- | --- | --- | --- |
| BOMI-IMPL-013 | Reporting and operational assurance | Owner and departmental reports that trace to records. Core reports can start from IMPL-007 and IMPL-008. Industry reports are added as each module’s slice lands. This is the reporting half of P12 | IMPL-008 for core reports. Each industry report waits for that module’s slice |
| BOMI-IMPL-014 | D Sams Oven & Table deployment configuration | Client configuration and pilot readiness for the first F&B deployment. Opening stock and opening balances come from a count and a reconciliation, not from an unverified import. CCTV is assessed separately and is not promised | IMPL-011 and IMPL-013’s F&B reports, plus the staging gate below |
| BOMI-IMPL-015 | AI management intelligence | P12 AI: evidence-linked explanation, anomalies, recommendations, and assisted configuration. No consequential decision. No direct write to authoritative tables | IMPL-006, the permission catalogue, and at least one module producing records. Not before that |

### Owner gates that are not feature packages

| Gate | What it authorises | When |
| --- | --- | --- |
| Staging providers | A non-production Supabase project, the NestJS host, a private R2 bucket, and Vercel for staging. No client data | After IMPL-002 is accepted, and before a live login screen or IMPL-014. Region and host are still undecided and stay owner decisions |
| Live login | The HTTP session route against that staging project | After the staging project exists. It is a thin use of IMPL-002, not a new industry |
| Production and live data | Production projects, payment, banking, CCTV, and any import of client records | A separate instruction. IMPL-014 may prepare the configuration and still must not take this step |
| Email and monitoring | Resend and a monitoring destination | Still recommendations. Not required to start IMPL-003 |

### Dependency diagram

```mermaid
flowchart TD
  impl1[IMPL-001 foundation accepted]
  impl2[IMPL-002 session accepted]
  impl3[IMPL-003 organisation and authority]
  impl4[IMPL-004 workforce]
  impl5[IMPL-005 workflow]
  impl6[IMPL-006 evidence and audit]
  impl7[IMPL-007 finance]
  impl8[IMPL-008 procurement and inventory]
  gate[Shared gate]
  hosp[IMPL-009 Hospitality]
  cons[IMPL-010 Construction]
  fb[IMPL-011 Food and Beverage]
  integ[IMPL-012 multi-module tenancy]
  report[IMPL-013 reporting]
  dsams[IMPL-014 D Sams configuration]
  ai[IMPL-015 AI]
  stage[Staging project owner gate]
  prod[Production and live data owner gate]

  impl1 --> impl2
  impl2 --> impl3
  impl2 --> stage
  impl3 --> impl4
  impl4 --> impl5
  impl5 --> impl7
  impl2 --> impl6
  impl5 --> impl6
  impl6 --> impl8
  impl7 --> impl8
  impl8 --> gate
  gate --> hosp
  gate --> cons
  gate --> fb
  hosp --> integ
  cons --> integ
  fb --> integ
  impl8 --> report
  fb --> report
  report --> dsams
  stage --> dsams
  impl6 --> ai
  gate --> ai
  dsams --> prod
```

### What can run at the same time

- IMPL-006 beside IMPL-004 and IMPL-005, except the part of evidence review that needs a named duty. That part waits for IMPL-005.
- IMPL-009, IMPL-010, and IMPL-011 beside each other after the shared gate.
- Industry report slices inside IMPL-013 as each module lands, without waiting for the other two modules.
- The staging-provider decision beside IMPL-003 through IMPL-008. It does not unblock those packages, and those packages must not create the project themselves.

What cannot run early: any industry workflow before IMPL-008, AI before evidence and permissions, D Sams configuration before the F&B module and the staging gate, and production before a separate owner instruction.

### Security and QA

Every package from IMPL-003 onward keeps the P21 conditions that apply to it: backend enforcement, tenant tests, permission tests, and an acceptance record. IMPL-007 adds financial tests. IMPL-008 adds inventory tests. IMPL-006 adds evidence tests. IMPL-009 through IMPL-011 repeat tenant tests for their own tables. A package is not accepted because it compiled.

### Production readiness

Local and staging work stay separate from production. IMPL-014 can be accepted as a configuration and still not be allowed to import live records or turn on payments or cameras. That permission is the production gate.

## Deliverable 5 — Repository alignment plan

Do not apply these edits until the owner approves this sequence. Historical IMPL-001 reports stay as history.

| Document | Change after approval | Leave untouched until then |
| --- | --- | --- |
| `docs/product/README.md` | Replace the “first implementation wave” paragraph so Hospitality and Construction are scheduled after the shared gate, not omitted from the programme. Keep D Sams as the first F&B deployment | Yes |
| `docs/implementation/BOMI-IMPL-001-session-report.md` section 20 | Add a pointer that the forward sentence is superseded by the approved roadmap. Do not rewrite the original sentence | Yes. It is a session record |
| `docs/domains/industry-modules.md` | Point each module at IMPL-009, IMPL-010, and IMPL-011, still not started | Yes |
| `docs/implementation/phase-register.md` | Add a note that P20 Stage 7’s “after the first deployment” timing is superseded for sequencing, while P20 remains the planning document. Do not create P22 | Yes |
| `README.md` | Describe the repository as the foundation plus the session package, and correct the isolation command | Yes |
| A new implementation register | Create it only after approval, listing IMPL-001 through IMPL-015 with the statuses above | Do not create it in this assignment |
| `docs/implementation/approval-register.md` | IMPL-002 acceptance is recorded. This proposal still does not authorise IMPL-003 | Yes |
| Accepted IMPL-001 closure text | Do not amend the historical recommendation. The owner-acceptance addendum already stands | Yes |
| Agent or Cursor rules | No roadmap rule exists in the repository. Do not add one until this proposal is approved | Yes |

## Decision gate

1. The existing sequence is right for the first two packages and wrong as a programme. Foundation then session matches P20 Stages 0 and the identity part of Stage 1. It stops there.
2. It does not fully reflect P00–P21. P20’s own later stages put Hospitality and Construction after an F&B pilot, and the product note repeats that. P10’s later approval removed the reason for holding Construction behind an approval gate, and the shared engines do not require one industry to finish before the others.
3. The architecture documents name all three modules. The implementation sequence does not. Only Food & Beverage is named as the next body of work.
4. Correct RD-001 through RD-005 and RD-008. Keep the AI order. Keep production behind an owner gate. Do not treat the P20 stage list as wrong about building the core first.
5. IMPL-003 should be organisation structure and the permission catalogue. It should not be Food & Beverage, Hospitality, Construction, or a live Supabase project.
6. Before the three industry workstreams implement features, IMPL-002 must be accepted and IMPL-003 through IMPL-008 must provide organisation, workforce, workflow, evidence and audit, finance, and procurement and inventory.
7. Live Supabase belongs at the staging-provider gate after IMPL-002 is accepted, before a live login or the D Sams deployment. It is not part of IMPL-003 and it is not production.
8. The recommended sequence is IMPL-001, IMPL-002, IMPL-003, IMPL-004, IMPL-005, with IMPL-006 overlapping from IMPL-002, then IMPL-007, IMPL-008, the shared gate, then IMPL-009, IMPL-010, and IMPL-011 in parallel, then IMPL-012, IMPL-013, the staging gate, IMPL-014, IMPL-015, and a separate production gate.

No implementation has been started from this report.
