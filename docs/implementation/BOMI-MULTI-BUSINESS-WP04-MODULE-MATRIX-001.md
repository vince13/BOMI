# WP04 — Module operating-context enforcement matrix (Tranche 3.2)

**Legend:** **V-B** = verified business-scoped; **V-T** = verified tenant-wide by design; **V-G** = verified group-scoped; **NI** = not implemented; **D** = deferred with prerequisite.

| Module | Capability | Routes / services | Business context | Permission | RLS | Cross-business test | Status |
|--------|------------|-------------------|------------------|------------|-----|---------------------|--------|
| Finance | Invoice/payment lists | `GET /operational/finance/*` | GUC subtree | finance.read | Yes | **V-B** T3.2 | V-B |
| Finance | Payments/invoices/journals POST | `business-control/finance/*` | Body + assert | finance.* | Yes | **V-B** T3.2 | V-B |
| Finance | Period summary | `reporting/operational-summary` | Query + assert | reporting.read | Yes | **V-B** T3.2 | V-B |
| Evidence | Object list/detail | `evidence/objects` | List filter + read | evidence.read | Yes | **V-B** T3.2 | V-B |
| Evidence | Download intent | R2 service | Row scope | evidence.read | Yes | Prior spec | V-B |
| Hospitality | Room lists | `operational/hosp/rooms` | GUC subtree | hospitality.read | Yes | **V-B** T3.2 | V-B |
| Construction | Operational lists | `operational/construct/*` | GUC pattern | construction.read | Yes | D (seed) | D |
| Forms | Lists | `GET /forms` | operatingBusinessListSql | — (list) | Yes | T3 Gate C | V-B |
| Workforce | Member lists | `GET /workforce/members` | operatingBusinessListSql | workforce.read | Yes | T3 Gate D | V-B |
| Workforce | Structure lists | `GET /workforce/departments`, `teams`, `positions`, `assignments` | operatingBusinessListSql | workforce.read | Yes | WP08 | V-B |
| Recruitment | Lists / overview / detail | `GET /recruitment/*` | resolveRecruitmentBusinessFilter + assert | recruitment.read | Yes | WP08 | V-B |
| Inventory | Lists / insights | operational inventory | GUC | inventory.read | Yes | T2 A,L; PWA header | V-B |
| Procurement | PO lists | operational procurement | GUC | procurement.read | Yes | T2 F,L | V-B |
| Access | Grants admin | access controllers | operating assert + filtered lists | access.* | Yes | WP09 | V-B |
| Workflow | Task lists | `GET /workflow/tasks` | operatingBusinessListSql | workflow.read (RLS) | Yes | WP09 | V-B |
| Organisation | Directory / hierarchy lists | `organisation/*` | GUC filter on lists | varies | Yes | WP09 | V-B |
| Reporting | Group aggregate | `group-operational-summary` | Tenant; per-business finance.read | shared.view_group_reporting | Yes | **V-G** T3.2 | V-G |
| Commerce | Storefront orders | BFF / SQL | Tenant + storefront.business_id | commerce.* | Yes | NI operational-read | D |
| Notifications | Email/SMS worker | notification-worker | **V-T** | Worker role | Yes | WP06 doc | D |
| Activation | Model A | onboarding + 0021/0094 | Initiate + starter GUC | access + module | Yes | T3 Gate A | V-B |
| Workers | Outbox | OutboxJobWorker | Payload GUC | actor operate | Yes | T3.1 | V-B |

**Note:** Group reporting (**V-G**) does not grant operational record drill-down without business grants and operating context (**V-B** on `operational-summary`).