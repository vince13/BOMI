# BOMI shared intelligence platform governance documentation

**Date:** 27 December 2026
**Status:** Implemented and verified locally; hosted migration, deployment and activation are **not performed** and remain approval gates.
**Baseline:** Accepted provider-independent AI infrastructure and controlled hosted activation, commit `e05d2a4` (runtime `9b96ede`), `docs/implementation/BOMI-AI-PROVIDER-INFRASTRUCTURE-ACCEPTANCE-REPORT-001.md`.

This folder is the design and operating documentation for the next BOMI AI phase: one shared, tenant-isolated intelligence platform with business provider management, granular permissions and review, five-module integration, usage and budget controls, scheduled analyses and a human-approved bridge from reviewed findings into ordinary BOMI workflow tasks.

## Document index

| Document                                                                     | Purpose                                                                                                                                                        |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [01-architecture-and-boundaries.md](01-architecture-and-boundaries.md)       | Shared platform architecture, trust boundaries, tenant/business isolation and explicit non-goals                                                                 |
| [02-provider-and-model-guide.md](02-provider-and-model-guide.md)             | Business-owned provider connections, safe synthetic checks, default models and model limits                                                                    |
| [03-permissions-and-review-governance.md](03-permissions-and-review-governance.md) | New AI permissions, exact-node rules, row-level security summary and human review/provenance rules                                                      |
| [04-module-integration.md](04-module-integration.md)                         | How Inventory, Commerce, Procurement, Operations and Finance enter the one shared platform                                                                      |
| [05-usage-cost-and-budgets.md](05-usage-cost-and-budgets.md)                 | Token/cost calculation, usage summaries, monthly budgets, warning/block behaviour and limits                                                                    |
| [06-scheduling.md](06-scheduling.md)                                         | Recurring analysis schedules, idempotent slots, double-gated worker runner and operating rules                                                                  |
| [07-workflow-integration.md](07-workflow-integration.md)                     | Human-approved handoff of reviewed AI recommendations into ordinary submitted workflow tasks                                                                    |
| [08-ux-assessment.md](08-ux-assessment.md)                                   | Information architecture, design rationale, permission-filtered UX and responsive evidence                                                                      |
| [09-migration-security-and-rls.md](09-migration-security-and-rls.md)         | Migration `0075`, policy `039`, ownership, grants, RLS, security verification and hosted apply procedure                                                       |
| [10-test-acceptance-evidence.md](10-test-acceptance-evidence.md)             | Exact local verification results, contracts and integrated scenarios                                                                                           |
| [11-deployment-rollback-and-activation.md](11-deployment-rollback-and-activation.md) | Deployment preconditions, safe activation order, rollback and operator runbook                                                                            |
| [12-risks-and-owner-decisions.md](12-risks-and-owner-decisions.md)          | Residual risks, open decisions, blockers and required owner approvals                                                                                           |

The phase acceptance report is:

- [`../BOMI-AI-PLATFORM-GOVERNANCE-ACCEPTANCE-REPORT-001.md`](../BOMI-AI-PLATFORM-GOVERNANCE-ACCEPTANCE-REPORT-001.md)

## Canonical implementation sources

| Layer                | Source                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database schema/RPC  | `database/migrations/0075_ai_platform_governance.sql`                                                                                                                                                                                                                                                                                                    |
| RLS/grants           | `database/policies/039_ai_platform_governance_rls.sql`                                                                                                                                                                                                                                                                                                   |
| Disposable SQL test  | `scripts/database/ai-platform-governance-disposable-test.mjs`                                                                                                                                                                                                                                                                                            |
| Shared validation    | `packages/validation/src/ai-provider-infrastructure.ts`                                                                                                                                                                                                                                                                                                  |
| Server governance    | `apps/server/src/modules/ai/application/platform-governance.ts`                                                                                                                                                                                                                                                                                          |
| Server routes        | `apps/server/src/api/ai.controller.ts`                                                                                                                                                                                                                                                                                                                   |
| Task-run integration | `apps/server/src/modules/ai/application/task-runs.ts`                                                                                                                                                                                                                                                                                                    |
| Schedule runner      | `apps/server/src/infrastructure/workers/ai-schedule-runner.service.ts`                                                                                                                                                                                                                                                                                   |
| Web governance UI    | `apps/web/src/components/intelligence/GovernancePanels.tsx`, `ProviderInfrastructure.tsx`, `ModuleIntelligencePanel.tsx`                                                                                                                                                                                                                                 |
| Web loader/navigation| `apps/web/src/lib/ai-workspace.server.ts`, `apps/web/src/lib/ai-governance.ts`, `apps/web/src/lib/nav-access.ts`                                                                                                                                                                                                                                          |
| Browser evidence     | `apps/web/tests/intelligence-pwa.spec.ts`; screenshots at `docs/implementation/frontend-screenshots/ai-platform-governance/` and locally under `.local/evidence/intelligence-platform-2026-12-27/`                                                                                                                                                       |

## Current safe state

- No hosted migration `0075` / policy `039` application, hosted deployment, real provider call, production record change, notification, recurring schedule loop or new spend was performed for this phase.
- Production worker and schedule runner remain disabled by default. `AiScheduleRunnerService` starts only when **both** `AI_TASK_WORKER_ENABLED=true` and `AI_SCHEDULE_RUNNER_ENABLED=true`.
- All local verification used synthetic fixtures and a local disposable PostgreSQL container. Browser tests used a local mock API.
- `DSams Oven & Table/` and `zList/` were neither modified nor included.
