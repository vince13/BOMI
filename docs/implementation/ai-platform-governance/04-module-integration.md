# Module integration specification

## 1. One shared platform, five module use cases

Inventory, Commerce, Procurement, Operations and Finance all use the same durable task infrastructure from the accepted baseline (`ai_task_runs`, `ai_task_run_attempts`, `ai_task_run_citations`, `ai_task_run_reviews`, the provider gateway and the opt-in worker). A module contributes only:

1. a use case in the server-side task catalogue (`apps/server/src/modules/ai/application/task-catalogue.ts`);
2. module read permissions checked at the exact requested node;
3. an optional entry point on its own page (`ModuleIntelligencePanel`);
4. human approval through the existing review and workflow-handoff paths.

Modules do not add provider adapters, credentials, HTTP clients to providers, queues, timers, cost tables, or direct writes of AI output into operational records.

## 2. Task catalogue and context manifests

All tasks are version `1` and require the model capabilities `structured_output`, `analysis` and `citations`. Every task output budget is 6,000 tokens. Each task has a shared context manifest read through the existing authorised task-context service; only minimised fields for the selected exact node are supplied and every output statement must cite supplied citation ids.

| Task key            | Human title                     | Supported exact nodes                                           | Required module permission(s)                                           | Context source kinds                                                                                | Module entry page(s)                    |
| ------------------- | ------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `inventory`         | Inventory position review       | legal entity, business, brand, branch, location                 | `inventory.read`                                                        | `inventory_item`, `inventory_location`, `inventory_movement`, `inventory_count`                    | `/inventory`                            |
| `product_performance` | Product performance review    | business only                                                   | `commerce.catalogue.read` **and** `commerce.order.read`                 | `commerce_product`, `commerce_product_variant`, `commerce_price`, `commerce_order`, `commerce_order_line` | `/orders`, `/storefront`                |
| `procurement`       | Procurement pipeline review     | legal entity, business, brand, branch, location                 | `procurement.read`                                                      | `procurement_supplier`, `procurement_requisition`, `procurement_order`, `procurement_receipt`, `procurement_invoice_match` | `/procurement`                          |
| `operations`        | Operational exceptions review   | legal entity, business, brand, branch, location                 | `reporting.read`                                                        | `operational_exception`                                                                             | `/reporting`                            |
| `finance`           | Finance control review          | legal entity, business, brand, branch, location                 | `finance.read`                                                          | `finance_ledger_account`, `finance_invoice`, `finance_payment`, `finance_budget`, `finance_commitment` | `/finance`                              |

The authoritative mapping for the UI is in `apps/web/src/lib/ai-governance.ts` (`AI_TASK_MODULE_PERMISSION_CODES`, `MODULE_INTELLIGENCE_CONFIGS`). The server enforces the same module requirements in `create_ai_task_run`, `create_ai_analysis_schedule`, `run_ai_analysis_schedule` and the controller/RPC checks. `product_performance` is business-scoped only in both validation and SQL.

### Request parameters

Every task run or schedule accepts the same bounded parameters:

- `periodDays`: integer 1–365, default 30;
- `maxRecords`: integer 1–50, default 25;
- `focus`: optional trimmed free text, 1–1,000 characters, omitted when empty.

Unsupported fields are rejected. The context manifest records the task key/version, exact node, period, generation timestamp, supplied record count and query counts; it never contains provider credentials.

## 3. Module entry panel

`apps/web/src/components/intelligence/ModuleIntelligencePanel.tsx` is a server-rendered component inserted below the page header/top summary on:

- `/inventory` (`moduleKey="inventory"`)
- `/procurement` (`moduleKey="procurement"`)
- `/reporting` (`moduleKey="operations"`)
- `/finance` (`moduleKey="finance"`)
- `/orders` and `/storefront` (`moduleKey="commerce"`)

Behaviour:

1. It resolves the module's first task and checks every required module read permission at the same exact node, using the server-side `can` helper.
2. It also requires at least one AI entry permission at that node: `ai.run_task`, `ai.read`, `ai.review_output`, `ai.submit_workflow`, `ai.view_usage`, `ai.manage_budgets`, `ai.manage_schedules`, `ai.manage_providers` or `ai.test_providers`.
3. If no node satisfies both conditions, the section is not rendered at all.
4. It prefers the first candidate node where the person holds `ai.run_task`; otherwise it uses the first candidate and labels the action **View intelligence** instead of **Open analysis task**.
5. It links to `/intelligence?task=<taskKey>&scopeType=<type>&scopeId=<id>#analysis-tasks`. The panel never calls a provider, never fetches task output and never exposes control actions.

The panel includes a plain-language advisory notice: output requires human review and can only be sent to Workflow by an authorised person after an accepted review.

## 4. Deep-link preselection

`apps/web/src/app/(app)/intelligence/page.tsx` reads optional `task`, `scopeType` and `scopeId` query values, accepts only the five known task keys and passes them to `IntelligenceWorkspace` / `ProviderInfrastructureWorkspace` / `TaskRunForm`.

- When the requested node is an allowed node for the actor, the task-run form opens with that task and scope preselected.
- When the requested scope has an active node default model (`ai_default_models`) that is an active compatible executable model at that node, the form preselects that model. Otherwise the person must choose an active compatible model manually.
- Preselection is convenience only. Creating the run still performs every server/SQL permission, model, scope, parameter and budget check. The form remains editable and never bypasses module permissions.

The module-pages E2E case verifies all six page links, the finance deep link (`Analysis task = finance`), the default-model preselection (`Qwen 3.6` in the fixture), and the restricted-employee behaviour (`/finance` shows a view-only link while `/inventory` and `/orders` hide the panel).

## 5. Module page changes in this phase

The module page edits are limited to inserting `ModuleIntelligencePanel` with the already-loaded `nodes` and `permissions`, plus folder-wide formatting changes from Prettier. No module business logic, database schema, operational API, approval rule or data display was changed.

| Page file | Change |
| --- | --- |
| `apps/web/src/app/(app)/inventory/page.tsx` | Adds inventory panel after page header. |
| `apps/web/src/app/(app)/procurement/page.tsx` | Adds procurement panel after page header. |
| `apps/web/src/app/(app)/reporting/page.tsx` | Adds operations panel after page header. |
| `apps/web/src/app/(app)/finance/page.tsx` | Adds finance panel after page header. |
| `apps/web/src/app/(app)/orders/page.tsx` | Adds commerce panel above order list/filter section. |
| `apps/web/src/app/(app)/storefront/page.tsx` | Adds commerce panel in the storefront workspace. |

## 6. Boundaries for future modules

A future module integration must:

- add a task definition and context manifest to the shared AI platform, not a module-local execution path;
- use exact-node module read permissions and `ai.run_task` at queue/run time;
- use `ModuleIntelligencePanel` or the same deep-link pattern, with no raw UUID inputs in user-facing forms;
- send reviewed findings through `bomi.create_ai_finding_workflow_task` only, preserving ordinary workflow decisions;
- never write model output directly to stock, orders, prices, payments, ledgers, supplier documents or permissions;
- never contact providers or handle credentials from a module page or module service.
