"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { tasksToOptions } from "../lib/entity-options";
import type { EntityOption } from "../lib/entity-options";
import type { JsonRecord } from "../lib/records";
import { SearchPick } from "./SearchPick";

export function WorkflowTaskActionForm({
  title,
  endpointTemplate,
  tasks,
  memberOptions,
  mode,
}: {
  title: string;
  endpointTemplate: string;
  tasks: JsonRecord[];
  memberOptions: EntityOption[];
  mode: "decision" | "escalate";
}) {
  const router = useRouter();
  const taskOptions = useMemo(() => tasksToOptions(tasks), [tasks]);
  const [taskId, setTaskId] = useState("");
  const [assignee, setAssignee] = useState("");
  const [decision, setDecision] = useState("approved");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selected = tasks.find((t) => String(t.id) === taskId);
  const scopeType = selected ? String(selected.scope_type ?? "") : "";
  const scopeId = selected ? String(selected.scope_id ?? "") : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!taskId || !scopeType || !scopeId) {
      setError("Select a task with a valid scope.");
      return;
    }
    if (mode === "escalate" && !assignee) {
      setError("Select an escalation recipient.");
      return;
    }
    setLoading(true);
    const body: Record<string, string> = {
      scopeType,
      scopeId,
      ...(mode === "decision" ? { decision } : { assigneeUserAccountId: assignee }),
    };
    const endpoint = endpointTemplate.replace("{taskId}", encodeURIComponent(taskId));
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setError(friendlyWorkflowError(data.message, mode));
        return;
      }
      setMessage(mode === "decision" ? "Decision recorded." : "Escalation recorded.");
      router.refresh();
    } catch {
      setError("Could not complete the request.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4"
      data-testid={`form-${title}`}
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <SearchPick
          label="Task"
          required
          value={taskId}
          onChange={setTaskId}
          options={taskOptions}
          placeholder="Search submitted tasks…"
          testId="workflow-task-search"
        />
        {mode === "decision" ? (
          <label className="block text-sm font-medium">
            Decision
            <select
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-2 py-2"
            >
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        ) : (
          <SearchPick
            label="Escalation recipient"
            required
            value={assignee}
            onChange={setAssignee}
            options={memberOptions}
            placeholder="Search staff with a linked login…"
            testId="workflow-escalation-search"
          />
        )}
        {selected ? (
          <p className="text-xs text-[var(--bomi-text-muted)]">Scope taken from task: {scopeType}</p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="rounded bg-green-50 p-2 text-sm" data-testid="form-success">
            {message}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {loading ? "Saving…" : "Submit"}
        </button>
      </form>
    </section>
  );
}

function friendlyWorkflowError(message: string | undefined, mode: "decision" | "escalate"): string {
  if (!message) return "Request refused.";
  if (message === "Request is not valid for the current records.") {
    return mode === "escalate"
      ? "Choose someone with an active tenant login (link staff on People & team if they are missing)."
      : "This task cannot be decided at that scope — confirm it is still submitted and that you are not approving your own submission.";
  }
  if (message === "Permission is not granted.") {
    return "Your account does not have workflow permission at this scope for this action.";
  }
  return message;
}