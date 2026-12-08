"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { tasksToOptions } from "../lib/entity-options";
import type { EntityOption } from "../lib/entity-options";
import type { JsonRecord } from "../lib/records";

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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selected = tasks.find((t) => String(t.id) === taskId);
  const scopeType = selected ? String(selected.scope_type ?? "") : "";
  const scopeId = selected ? String(selected.scope_id ?? "") : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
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
        setError(data.message ?? "Request refused.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not complete the request.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <SearchPick
          label="Task"
          required
          value={taskId}
          onChange={setTaskId}
          options={taskOptions}
          placeholder="Search submitted tasks…"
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
            placeholder="Search staff…"
          />
        )}
        {selected ? (
          <p className="text-xs text-[var(--bomi-text-muted)]">
            Scope taken from task: {scopeType}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
            {error}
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

function SearchPick({
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  options: EntityOption[];
  placeholder?: string;
  required?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = options.filter(
    (o) =>
      o.label.toLowerCase().includes(query.toLowerCase()) ||
      o.id.toLowerCase().includes(query.toLowerCase()),
  );
  const current = options.find((o) => o.id === value);
  return (
    <div>
      <span className="block text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </span>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm"
        aria-autocomplete="list"
      />
      {current ? (
        <p className="mt-1 text-sm text-[var(--bomi-good)]">Selected: {current.label}</p>
      ) : null}
      <ul
        className="mt-2 max-h-36 overflow-y-auto rounded-md border border-[var(--bomi-border)]"
        role="listbox"
        aria-label={label}
      >
        {filtered.length === 0 ? (
          <li className="px-3 py-2 text-sm text-[var(--bomi-text-muted)]">No matches.</li>
        ) : (
          filtered.slice(0, 40).map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                role="option"
                aria-selected={value === opt.id}
                onClick={() => {
                  onChange(opt.id);
                  setQuery(opt.label);
                }}
                className={`w-full px-3 py-2 text-left text-sm hover:bg-[var(--bomi-surface)] ${
                  value === opt.id ? "bg-[var(--bomi-surface)] font-medium" : ""
                }`}
              >
                {opt.label}
                {opt.detail ? (
                  <span className="ml-2 text-xs text-[var(--bomi-text-muted)]">{opt.detail}</span>
                ) : null}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
