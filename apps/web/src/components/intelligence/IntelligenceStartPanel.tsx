"use client";

import type { IntelligenceTabId } from "../../lib/intelligence-tabs";
import { INTELLIGENCE_TAB_LABELS } from "../../lib/intelligence-tabs";

export function IntelligenceStartPanel({
  canRecordAnalysis,
  canRunAiTasks,
  canManageProviders,
  onGoTo,
}: {
  canRecordAnalysis: boolean;
  canRunAiTasks: boolean;
  canManageProviders: boolean;
  onGoTo: (tab: IntelligenceTabId) => void;
}) {
  const steps: {
    tab: IntelligenceTabId;
    title: string;
    body: string;
    show: boolean;
  }[] = [
    {
      tab: "recorded",
      title: "Write or read team notes",
      body: "Use Recorded notes when a person documents an explanation, risk or recommendation and links it to a real invoice, item or other record. Nothing on that tab runs external AI or changes data.",
      show: true,
    },
    {
      tab: "ai-tasks",
      title: "Run or review AI analysis",
      body: "Use AI analysis to queue a governed task (inventory, finance, procurement, operations or commerce). Results are suggestions only—you review them and may send accepted items to Workflow; BOMI never updates stock, ledgers or orders by itself.",
      show: true,
    },
    {
      tab: "reference",
      title: "Manage labels and prompts",
      body: "Model labels and prompt versions give context to human-recorded work. They are not the same as live provider models on the administration tab.",
      show: canRecordAnalysis,
    },
    {
      tab: "admin",
      title: "Configure providers, spend and schedules",
      body: "Administrators connect business-owned AI providers, check connectivity, set monthly estimated-cost limits and recurring analysis. Everyday users can usually ignore this tab.",
      show: canManageProviders,
    },
  ];

  return (
    <div
      id="intelligence-panel-start"
      role="tabpanel"
      aria-labelledby="intelligence-tab-start"
      data-testid="intelligence-panel-start"
      className="mt-5 flex flex-col gap-5"
    >
      <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 shadow-[var(--bomi-shadow-sm)] sm:p-6">
        <h2 className="text-lg font-semibold text-[var(--bomi-ink)]">How to use Intelligence</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          This page brings together <strong className="font-semibold text-[var(--bomi-ink)]">human</strong>{" "}
          notes and <strong className="font-semibold text-[var(--bomi-ink)]">AI-assisted</strong>{" "}
          analysis. Use the tabs above to switch sections. You will only see actions your organisation
          has allowed at your levels.
        </p>
        <ul className="mt-4 space-y-1.5 text-sm text-[var(--bomi-text-muted)]">
          <li>
            <span className="font-medium text-[var(--bomi-ink)]">Safe by design:</span> findings are
            advice until a person approves them; operational records are never changed from here.
          </li>
          <li>
            <span className="font-medium text-[var(--bomi-ink)]">Costs:</span> usage and budgets use{" "}
            <em>estimated</em> amounts from configured model rates—not provider invoices.
          </li>
          <li>
            <span className="font-medium text-[var(--bomi-ink)]">From your module:</span> Inventory,
            Finance and other pages include a small card that opens AI analysis with the right task
            preselected.
          </li>
        </ul>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {steps
          .filter((step) => step.show)
          .map((step) => (
            <button
              key={step.tab}
              type="button"
              onClick={() => onGoTo(step.tab)}
              className="bomi-focus-ring rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 text-left shadow-[var(--bomi-shadow-sm)] transition hover:border-[var(--bomi-copper)]/40 sm:p-5"
              data-testid={`intelligence-start-link-${step.tab}`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-copper)]">
                {INTELLIGENCE_TAB_LABELS[step.tab].label}
              </p>
              <p className="mt-1 text-base font-semibold text-[var(--bomi-ink)]">{step.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">{step.body}</p>
              <span className="mt-3 inline-block text-sm font-semibold text-[var(--bomi-ink)] underline-offset-2">
                Open this tab →
              </span>
            </button>
          ))}
      </div>

      {canRunAiTasks ? (
        <div className="rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-3 text-sm text-[var(--bomi-text-muted)]">
          <strong className="font-semibold text-[var(--bomi-ink)]">Quick path:</strong> open{" "}
          <button
            type="button"
            className="font-semibold text-[var(--bomi-ink)] underline underline-offset-2"
            onClick={() => onGoTo("ai-tasks")}
          >
            AI analysis
          </button>{" "}
          to queue a run at your business or location.
        </div>
      ) : null}
    </div>
  );
}