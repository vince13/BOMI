import Link from "next/link";
import type { EffectivePermission, NodeChoice } from "../../lib/organisation.server";
import { can } from "../../lib/organisation.server";
import {
  AI_TASK_MODULE_PERMISSION_CODES,
  MODULE_INTELLIGENCE_CONFIGS,
} from "../../lib/ai-governance";

const AI_ENTRY_PERMISSIONS = [
  "ai.run_task",
  "ai.read",
  "ai.review_output",
  "ai.submit_workflow",
  "ai.view_usage",
  "ai.manage_budgets",
  "ai.manage_schedules",
  "ai.manage_providers",
  "ai.test_providers",
] as const;

export interface ModuleIntelligencePanelProps {
  moduleKey: string;
  nodes: readonly NodeChoice[];
  permissions: readonly EffectivePermission[];
  className?: string;
}

/**
 * Compact module entry point into the one shared intelligence platform.
 * It renders only when the person holds both an AI permission and the module
 * read permission at the same node; no module-specific provider adapter,
 * credential store, queue or execution path exists here.
 */
export function ModuleIntelligencePanel({
  moduleKey,
  nodes,
  permissions,
  className = "",
}: ModuleIntelligencePanelProps) {
  const config = MODULE_INTELLIGENCE_CONFIGS[moduleKey];
  if (!config) return null;
  const task = config.tasks[0];
  if (!task) return null;
  const moduleCodes = AI_TASK_MODULE_PERMISSION_CODES[task.taskKey];
  const candidates = nodes.filter((node) => {
    const hasModule = moduleCodes.every((code) => can(permissions, code, node));
    if (!hasModule) return false;
    return AI_ENTRY_PERMISSIONS.some((code) => can(permissions, code, node));
  });
  if (candidates.length === 0) return null;
  const preferred =
    candidates.find((node) => can(permissions, "ai.run_task", node)) ?? candidates[0];
  if (!preferred) return null;
  const canRun = can(permissions, "ai.run_task", preferred);
  const query = new URLSearchParams({
    task: task.taskKey,
    scopeType: preferred.scopeType,
    scopeId: preferred.id,
    tab: "ai-tasks",
  });
  const href = `/intelligence?${query.toString()}#analysis-tasks`;
  const actionLabel = canRun ? "Open analysis task" : "View intelligence";

  return (
    <section
      data-testid={`module-intelligence-${moduleKey}`}
      aria-labelledby={`module-intelligence-${moduleKey}-title`}
      className={`mt-5 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-copper)]">
            Shared intelligence · {config.label}
          </p>
          <h2
            id={`module-intelligence-${moduleKey}-title`}
            className="mt-1 text-base font-semibold tracking-tight text-[var(--bomi-ink)]"
          >
            {task.title}
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {config.summary}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
            Suggested level:{" "}
            <span className="font-medium text-[var(--bomi-text)]">{preferred.name}</span>
            {" · "}
            {task.summary} Output is advisory, requires human review and can only be sent to
            Workflow by an authorised person with a review accepted.
          </p>
        </div>
        <Link
          href={href}
          data-testid={`module-intelligence-link-${moduleKey}`}
          className="bomi-btn-secondary bomi-focus-ring inline-flex shrink-0 items-center justify-center text-sm font-semibold"
        >
          {actionLabel}
        </Link>
      </div>
    </section>
  );
}
