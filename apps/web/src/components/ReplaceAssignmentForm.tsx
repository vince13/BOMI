"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { NodeChoice } from "../lib/organisation.server";
import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../lib/api-form-scope";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";
import { ScopeLevelGuideDetails } from "./ScopeLevelGuideDetails";

export interface AssignmentChoice {
  id: string;
  label: string;
  detail: string;
  scopeType: FormScopeType;
  scopeId: string;
}

interface ScopedOption {
  id: string;
  label: string;
  detail?: string;
  scope_type: string;
  scope_id: string;
}

export function ReplaceAssignmentForm({
  assignments,
  nodes,
  positions,
  departments,
  teams,
}: {
  assignments: readonly AssignmentChoice[];
  nodes: readonly NodeChoice[];
  positions: readonly ScopedOption[];
  departments: readonly ScopedOption[];
  teams: readonly ScopedOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const first = assignments[0];
  const [assignmentId, setAssignmentId] = useState(first?.id ?? "");
  const selected = assignments.find((item) => item.id === assignmentId);
  const [scopeType, setScopeType] = useState<FormScopeType>(first?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(first?.scopeId ?? "");
  const [departmentId, setDepartmentId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);
  const scopedPositions = useMemo(
    () => positions.filter((row) => row.scope_type === scopeType && row.scope_id === scopeId),
    [positions, scopeType, scopeId],
  );
  const scopedDepartments = useMemo(
    () => departments.filter((row) => row.scope_type === scopeType && row.scope_id === scopeId),
    [departments, scopeType, scopeId],
  );
  const scopedTeams = useMemo(
    () => teams.filter((row) => row.scope_type === scopeType && row.scope_id === scopeId),
    [teams, scopeType, scopeId],
  );

  const canSubmit =
    !busy &&
    Boolean(assignmentId) &&
    Boolean(scopeId) &&
    Boolean(departmentId || teamId || positionId);

  function chooseAssignment(id: string) {
    setAssignmentId(id);
    const next = assignments.find((item) => item.id === id);
    if (next) {
      setScopeType(next.scopeType);
      setScopeId(next.scopeId);
      setDepartmentId("");
      setTeamId("");
      setPositionId("");
    }
  }

  function changeLevel(type: FormScopeType) {
    setScopeType(type);
    setScopeId(nodes.find((node) => node.scopeType === type)?.id ?? "");
    setDepartmentId("");
    setTeamId("");
    setPositionId("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!assignmentId) {
      setError("Choose the assignment to change.");
      return;
    }
    if (!scopeId) {
      setError("Choose the new organisational scope.");
      return;
    }
    if (!departmentId && !teamId && !positionId) {
      setError("Choose a department, team or position for the new assignment.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `/api/bomi/workforce/assignments/${encodeURIComponent(assignmentId)}/replace`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          credentials: "same-origin",
          body: JSON.stringify({
            scopeType,
            scopeId,
            departmentId: departmentId || null,
            teamId: teamId || null,
            positionId: positionId || null,
          }),
        },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "The assignment could not be changed.");
        return;
      }
      const summary = "Assignment changed. The previous assignment is kept as ended history.";
      setMessage(summary);
      toast.success(summary);
      router.refresh();
    } catch {
      setError("The assignment could not be changed. No success is claimed.");
    } finally {
      setBusy(false);
    }
  }

  if (assignments.length === 0) {
    return (
      <FormCard title="Change an assignment">
        <p className="text-sm text-[var(--bomi-text-muted)]">
          No active assignments are visible to change.
        </p>
      </FormCard>
    );
  }

  return (
    <FormCard
      title="Change an assignment"
      description="Ends the selected assignment and creates a new active one. History is preserved; the old row is never deleted or overwritten."
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="replace-assignment" className="block text-sm font-medium">
            Current assignment *
          </label>
          <select
            id="replace-assignment"
            className="bomi-input bomi-focus-ring"
            value={assignmentId}
            onChange={(event) => chooseAssignment(event.target.value)}
            required
          >
            {assignments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} · {item.detail}
              </option>
            ))}
          </select>
          {selected ? (
            <p className="mt-1 text-xs text-[var(--bomi-muted)]">
              Current: {SCOPE_LEVEL_GUIDE[selected.scopeType].label} · {selected.detail}
            </p>
          ) : null}
        </div>

        <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
          <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
            New placement
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="replace-level" className="block text-sm font-medium">
                Level
              </label>
              <select
                id="replace-level"
                className="bomi-input bomi-focus-ring"
                value={scopeType}
                onChange={(event) => changeLevel(event.target.value as FormScopeType)}
              >
                {[...new Set(nodes.map((node) => node.scopeType))].map((type) => (
                  <option key={type} value={type}>
                    {SCOPE_LEVEL_GUIDE[type].label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--bomi-muted)]">
                {SCOPE_LEVEL_GUIDE[scopeType].summary}
              </p>
            </div>
            <div>
              <label htmlFor="replace-place" className="block text-sm font-medium">
                Specific place
              </label>
              <select
                id="replace-place"
                className="bomi-input bomi-focus-ring"
                value={scopeId}
                onChange={(event) => setScopeId(event.target.value)}
                required
              >
                <option value="">Choose node</option>
                {scopedNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <ScopeLevelGuideDetails activeScopeType={scopeType} />
            </div>
            <div>
              <label htmlFor="replace-department" className="block text-sm font-medium">
                Department (optional)
              </label>
              <select
                id="replace-department"
                className="bomi-input bomi-focus-ring"
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
              >
                <option value="">None</option>
                {scopedDepartments.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="replace-team" className="block text-sm font-medium">
                Team (optional)
              </label>
              <select
                id="replace-team"
                className="bomi-input bomi-focus-ring"
                value={teamId}
                onChange={(event) => setTeamId(event.target.value)}
              >
                <option value="">None</option>
                {scopedTeams.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="replace-position" className="block text-sm font-medium">
                Position (optional)
              </label>
              <select
                id="replace-position"
                className="bomi-input bomi-focus-ring"
                value={positionId}
                onChange={(event) => setPositionId(event.target.value)}
              >
                <option value="">None</option>
                {scopedPositions.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="rounded bg-green-50 p-2 text-sm">
            {message}
          </p>
        ) : null}
        <button
          type="submit"
          className="bomi-btn-primary bomi-focus-ring disabled:cursor-not-allowed"
          disabled={!canSubmit}
        >
          {busy ? "Changing…" : "Change assignment"}
        </button>
      </form>
    </FormCard>
  );
}
