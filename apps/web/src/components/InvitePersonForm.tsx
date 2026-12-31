"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { NodeChoice } from "../lib/organisation.server";
import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../lib/api-form-scope";
import { ScopeLevelGuideDetails } from "./ScopeLevelGuideDetails";
import type { RoleTemplateSummary } from "./RoleTemplateApplyForm";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";
import { PermissionPicker, permissionGroupLabel, type PermissionOption } from "./PermissionPicker";
import {
  groupPermissionsByCategory,
  PERMISSION_CATEGORY_LABELS,
  type PermissionCategory,
} from "../lib/permission-summary";

interface ScopedRow {
  id: string;
  name: string;
  scope_type: string;
  scope_id: string;
}

export interface InvitePositionRow extends ScopedRow {
  responsibility?: string;
}

export function InvitePersonForm({
  nodes,
  grantNodes,
  positions,
  departments,
  teams,
  roleTemplates,
  permissions,
  structureNodes,
  defaultScope,
}: {
  nodes: readonly NodeChoice[];
  grantNodes: readonly NodeChoice[];
  positions: readonly InvitePositionRow[];
  departments: readonly ScopedRow[];
  teams: readonly ScopedRow[];
  roleTemplates: readonly RoleTemplateSummary[];
  permissions: readonly PermissionOption[];
  structureNodes: readonly NodeChoice[];
  defaultScope?: { type: FormScopeType; id: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<"configure" | "review">("configure");
  const [email, setEmail] = useState("");
  const [legalName, setLegalName] = useState("");
  const initialScopeType =
    defaultScope?.type ?? nodes.find((n) => n.scopeType === "business")?.scopeType ?? nodes[0]?.scopeType ?? "business";
  const initialScopeId =
    defaultScope?.id ??
    nodes.find((n) => n.scopeType === initialScopeType)?.id ??
    nodes[0]?.id ??
    "";
  const [scopeType, setScopeType] = useState<FormScopeType>(initialScopeType);
  const [scopeId, setScopeId] = useState(initialScopeId);
  const [positionKey, setPositionKey] = useState("");
  const [customPosition, setCustomPosition] = useState("");
  const [positionResponsibility, setPositionResponsibility] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [teamId, setTeamId] = useState("");
  const [roleTemplateId, setRoleTemplateId] = useState("");
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);
  const grantAllowed = grantNodes.some(
    (node) => node.scopeType === scopeType && node.id === scopeId,
  );
  const scopePositions = positions.filter(
    (row) => row.scope_type === scopeType && row.scope_id === scopeId,
  );
  const scopeDepartments = departments.filter(
    (row) => row.scope_type === scopeType && row.scope_id === scopeId,
  );
  const scopeTeams = teams.filter(
    (row) => row.scope_type === scopeType && row.scope_id === scopeId,
  );
  const businessTemplates = useMemo(
    () => roleTemplates.filter((template) => template.scopeKind === "business"),
    [roleTemplates],
  );
  const selectedPermissions = useMemo(
    () => permissions.filter((permission) => selected.includes(permission.id)),
    [permissions, selected],
  );
  const permissionSummary = groupPermissionsByCategory(selectedPermissions);
  const positionName =
    positionKey === "custom"
      ? customPosition.trim()
      : (scopePositions.find((row) => row.id === positionKey)?.name ?? "");
  const template = businessTemplates.find((item) => item.id === roleTemplateId);
  const scopeLabel = `${SCOPE_LEVEL_GUIDE[scopeType].label} · ${
    nodes.find((node) => node.scopeType === scopeType && node.id === scopeId)?.name ?? "Not chosen"
  }`;
  const canCreatePositions = structureNodes.some(
    (node) => node.scopeType === scopeType && node.id === scopeId,
  );

  function changeScope(type: FormScopeType, id: string) {
    setScopeType(type);
    setScopeId(id);
    setPositionKey("");
    setCustomPosition("");
    setDepartmentId("");
    setTeamId("");
    setRoleTemplateId("");
    const allowed = grantNodes.some((node) => node.scopeType === type && node.id === id);
    if (!allowed) setSelected([]);
  }

  function validate(): string | null {
    if (!email.trim()) return "Enter the invitee email.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Enter a valid email address.";
    if (!legalName.trim()) return "Enter the person's legal name.";
    if (!scopeId) return "Choose the organisational scope.";
    if (positionKey === "custom" && !customPosition.trim())
      return "Enter the custom position name.";
    if (selected.length > 0 && !grantAllowed) {
      return "You cannot grant permissions at this scope. Choose a scope where you administer access.";
    }
    return null;
  }

  const canReview = validate() === null;

  function review() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setStep("review");
  }

  async function send() {
    const problem = validate();
    if (problem) {
      setError(problem);
      setStep("configure");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = {
        email: email.trim(),
        legalName: legalName.trim(),
        scopeType,
        scopeId,
        permissionCodes: selectedPermissions.map((permission) => permission.code),
      };
      if (positionKey === "custom") {
        body.positionTitle = customPosition.trim();
        if (positionResponsibility.trim())
          body.positionResponsibility = positionResponsibility.trim();
      } else if (positionKey) {
        body.positionId = positionKey;
      }
      if (departmentId) body.departmentId = departmentId;
      if (teamId) body.teamId = teamId;
      if (roleTemplateId) body.roleTemplateId = roleTemplateId;

      const response = await fetch("/api/bomi/workforce/staff-onboarding", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as {
        message?: string;
        invited?: boolean;
        permissionsApplied?: { inserted: number; skipped: number };
        roleTemplateApplied?: { inserted: number; skipped: number };
        reusedMember?: boolean;
        reusedEmployment?: boolean;
        assignmentReused?: boolean;
      };
      if (!response.ok) {
        setError(result.message ?? "The invitation could not be completed.");
        setStep("configure");
        return;
      }
      const granted = result.permissionsApplied?.inserted ?? 0;
      const templateGrants = result.roleTemplateApplied?.inserted ?? 0;
      const summary = [
        result.invited
          ? `Invitation sent to ${email.trim()}.`
          : `${email.trim()} already has a login. No new invitation email was sent; the existing account is linked to this tenant.`,
        result.reusedMember ? "The existing staff record was reused." : null,
        result.reusedEmployment ? "The existing employment was reused." : null,
        result.assignmentReused ? "The existing assignment was reused." : null,
        positionName ? `Position: ${positionName}.` : null,
        roleTemplateId && template ? `Role: ${template.label}.` : null,
        granted + templateGrants > 0
          ? `${granted + templateGrants} new permission grant(s) created.`
          : "No new permission grants were needed.",
      ]
        .filter(Boolean)
        .join(" ");
      setMessage(summary);
      toast.success(summary);
      setStep("configure");
      setEmail("");
      setLegalName("");
      setSelected([]);
      setPositionKey("");
      setCustomPosition("");
      setDepartmentId("");
      setTeamId("");
      setRoleTemplateId("");
      router.refresh();
    } catch {
      setError("The invitation could not be completed. No success is claimed.");
      setStep("configure");
    } finally {
      setBusy(false);
    }
  }

  if (nodes.length === 0) {
    return (
      <FormCard title="Invite a person">
        <p className="text-sm text-[var(--bomi-text-muted)]">
          You need employment management permission at a business, branch or location before you can
          invite someone.
        </p>
      </FormCard>
    );
  }

  return (
    <FormCard
      title="Invite a person"
      description="Set the person's position, scope, role and permissions before sending the invitation. Nothing is activated in the interface alone: the server writes membership, workforce and grant records."
    >
      {step === "review" ? (
        <div className="space-y-4">
          <div className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
            <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Review invitation</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              <Review label="Name" value={legalName} />
              <Review label="Email" value={email} />
              <Review label="Position" value={positionName || "No position recorded"} />
              <Review label="Scope" value={scopeLabel} />
              <Review
                label="Department"
                value={scopeDepartments.find((row) => row.id === departmentId)?.name ?? "None"}
              />
              <Review
                label="Team"
                value={scopeTeams.find((row) => row.id === teamId)?.name ?? "None"}
              />
              <Review label="Role template" value={template?.label ?? "None"} />
              <Review
                label="Permissions"
                value={
                  selectedPermissions.length === 0
                    ? "None assigned yet"
                    : `${selectedPermissions.length} selected`
                }
              />
            </dl>
            {selectedPermissions.length > 0 ? (
              <div className="mt-3 grid gap-2 text-sm">
                {(["read", "change", "approve", "admin"] as PermissionCategory[]).map(
                  (category) => {
                    const items = permissionSummary[category];
                    if (items.length === 0) return null;
                    return (
                      <p key={category}>
                        <span className="font-medium">{PERMISSION_CATEGORY_LABELS[category]}:</span>{" "}
                        {items.map((permission) => permission.name).join(", ")}
                      </p>
                    );
                  },
                )}
                <p className="text-xs text-[var(--bomi-text-muted)]">
                  Modules:{" "}
                  {[
                    ...new Set(
                      selectedPermissions.map((permission) =>
                        permissionGroupLabel(permission.code),
                      ),
                    ),
                  ].join(", ")}
                  .
                </p>
              </div>
            ) : null}
          </div>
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
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring"
              onClick={() => setStep("configure")}
              disabled={busy}
            >
              Back
            </button>
            <button
              type="button"
              className="bomi-btn-primary bomi-focus-ring"
              onClick={() => void send()}
              disabled={busy}
            >
              {busy ? "Sending…" : "Send invitation"}
            </button>
          </div>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="invite-name" className="block text-sm font-medium">
                Legal name *
              </label>
              <input
                id="invite-name"
                className="bomi-input bomi-focus-ring"
                value={legalName}
                onChange={(event) => setLegalName(event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="invite-email" className="block text-sm font-medium">
                Email *
              </label>
              <input
                id="invite-email"
                type="email"
                className="bomi-input bomi-focus-ring"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>

          <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
            <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
              Where does this person belong?
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="invite-level" className="block text-sm font-medium">
                  Level
                </label>
                <select
                  id="invite-level"
                  className="bomi-input bomi-focus-ring"
                  value={scopeType}
                  onChange={(event) => {
                    const type = event.target.value as FormScopeType;
                    const first = nodes.find((node) => node.scopeType === type);
                    changeScope(type, first?.id ?? "");
                  }}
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
                <label htmlFor="invite-place" className="block text-sm font-medium">
                  Specific place
                </label>
                <select
                  id="invite-place"
                  className="bomi-input bomi-focus-ring"
                  value={scopeId}
                  onChange={(event) => changeScope(scopeType, event.target.value)}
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
            </div>
            <ScopeLevelGuideDetails activeScopeType={scopeType} className="mt-3" />
            {!grantAllowed ? (
              <p className="mt-3 text-xs leading-relaxed text-[var(--bomi-warn)]">
                You do not administer access at this scope. You can invite and record employment,
                but role and permission assignment will be unavailable until an access administrator
                adds it.
              </p>
            ) : null}
          </fieldset>

          <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
            <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
              Position and team
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="invite-position" className="block text-sm font-medium">
                  Position
                </label>
                <select
                  id="invite-position"
                  className="bomi-input bomi-focus-ring"
                  value={positionKey}
                  onChange={(event) => setPositionKey(event.target.value)}
                >
                  <option value="">No position recorded</option>
                  {scopePositions.map((position) => (
                    <option key={position.id} value={position.id}>
                      {position.name}
                    </option>
                  ))}
                  {canCreatePositions ? (
                    <option value="custom">Other / custom position</option>
                  ) : null}
                </select>
                {!canCreatePositions ? (
                  <p className="mt-1 text-xs text-[var(--bomi-muted)]">
                    Ask a structure administrator to create new positions.
                  </p>
                ) : null}
              </div>
              <div>
                <label htmlFor="invite-department" className="block text-sm font-medium">
                  Department (optional)
                </label>
                <select
                  id="invite-department"
                  className="bomi-input bomi-focus-ring"
                  value={departmentId}
                  onChange={(event) => setDepartmentId(event.target.value)}
                >
                  <option value="">None</option>
                  {scopeDepartments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>
              {positionKey === "custom" ? (
                <>
                  <div>
                    <label htmlFor="invite-position-title" className="block text-sm font-medium">
                      Custom position title *
                    </label>
                    <input
                      id="invite-position-title"
                      className="bomi-input bomi-focus-ring"
                      value={customPosition}
                      onChange={(event) => setCustomPosition(event.target.value)}
                      placeholder="Example: Chairman, Finance Manager"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-position-duty" className="block text-sm font-medium">
                      Responsibility (optional)
                    </label>
                    <input
                      id="invite-position-duty"
                      className="bomi-input bomi-focus-ring"
                      value={positionResponsibility}
                      onChange={(event) => setPositionResponsibility(event.target.value)}
                      placeholder="One sentence on what this role owns"
                    />
                  </div>
                </>
              ) : null}
              <div>
                <label htmlFor="invite-team" className="block text-sm font-medium">
                  Team (optional)
                </label>
                <select
                  id="invite-team"
                  className="bomi-input bomi-focus-ring"
                  value={teamId}
                  onChange={(event) => setTeamId(event.target.value)}
                >
                  <option value="">None</option>
                  {scopeTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>

          {grantAllowed ? (
            <>
              <div>
                <label htmlFor="invite-role" className="block text-sm font-medium">
                  Role template (optional starting point)
                </label>
                <select
                  id="invite-role"
                  className="bomi-input bomi-focus-ring"
                  value={roleTemplateId}
                  onChange={(event) => setRoleTemplateId(event.target.value)}
                  disabled={scopeType !== "business"}
                >
                  <option value="">None</option>
                  {scopeType === "business"
                    ? businessTemplates.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label} ({item.permissionCount} permissions)
                        </option>
                      ))
                    : null}
                </select>
                <p className="mt-1 text-xs text-[var(--bomi-muted)]">
                  {scopeType === "business"
                    ? "A template provides a starting bundle. You can add or remove individual permissions below."
                    : "Business role templates are available only at a business level. Choose individual permissions below."}
                </p>
              </div>
              <PermissionPicker
                permissions={permissions}
                selected={selected}
                onChange={setSelected}
                scopeType={scopeType}
              />
            </>
          ) : null}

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
            className="bomi-btn-primary bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canReview || busy}
            aria-disabled={!canReview || busy}
          >
            Review invitation
          </button>
        </form>
      )}
    </FormCard>
  );
}

function Review({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm text-[var(--bomi-text)]">{value}</dd>
    </div>
  );
}
