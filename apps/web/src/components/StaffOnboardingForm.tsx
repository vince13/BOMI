"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { NodeChoice } from "../lib/organisation.server";
import {
  buildScopedRequestFields,
  isApiFormSubmitDisabled,
  type FormScopeType,
} from "../lib/api-form-scope";
import type { RoleTemplateSummary } from "./RoleTemplateApplyForm";
import { useToast } from "./ToastProvider";

export function StaffOnboardingForm({
  nodes,
  roleTemplates,
}: {
  nodes: readonly NodeChoice[];
  roleTemplates: readonly RoleTemplateSummary[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [legalName, setLegalName] = useState("");
  const [scopeType, setScopeType] = useState<FormScopeType>(nodes[0]?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [roleTemplateId, setRoleTemplateId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);
  const businessTemplates = useMemo(
    () => roleTemplates.filter((template) => template.scopeKind === "business"),
    [roleTemplates],
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const scoped = buildScopedRequestFields(true, scopeType, scopeId, false);
    if (!scoped.ok) {
      setMessage(scoped.message);
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const body: Record<string, string | null> = {
        email: email.trim(),
        legalName: legalName.trim(),
        ...scoped.fields,
      };
      if (roleTemplateId) body.roleTemplateId = roleTemplateId;
      const response = await fetch("/api/bomi/workforce/staff-onboarding", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as { message?: string; invited?: boolean };
      if (!response.ok) {
        setMessage(result.message ?? "Onboarding failed.");
        return;
      }
      const summary = result.invited
        ? "Staff invited, workforce record created, employment recorded."
        : "Staff linked to existing login, workforce record created.";
      setMessage(summary);
      toast.success(summary);
      setEmail("");
      setLegalName("");
      router.refresh();
    } catch {
      setMessage("Staff onboarding could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  const disabled = isApiFormSubmitDisabled({
    loading,
    scope: true,
    scopeType,
    scopeId,
    nodeCount: nodes.length,
    allowTenantScope: false,
  });

  return (
    <section className="mt-8 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-lg font-semibold">Add staff with login</h2>
      <p className="mt-1 text-sm text-[var(--bomi-muted)]">
        Invite email, create workforce member + active employment, optionally apply a business role
        template. Role templates need grant administration at the business node.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        <div>
          <label htmlFor="staff-email" className="block text-sm font-medium">
            Email *
          </label>
          <input
            id="staff-email"
            type="email"
            required
            className="mt-1 w-full max-w-md rounded border border-[var(--bomi-line)] px-2 py-2 text-sm"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="staff-legal-name" className="block text-sm font-medium">
            Legal name *
          </label>
          <input
            id="staff-legal-name"
            required
            className="mt-1 w-full max-w-md rounded border border-[var(--bomi-line)] px-2 py-2 text-sm"
            value={legalName}
            onChange={(event) => setLegalName(event.target.value)}
          />
        </div>
        <fieldset className="rounded border border-[var(--bomi-line)] p-3">
          <legend className="text-sm font-medium">Organisational scope</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-scope-type" className="block text-sm">
                Scope type
              </label>
              <select
                id="staff-scope-type"
                className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
                value={scopeType}
                onChange={(event) => {
                  const next = event.target.value as FormScopeType;
                  setScopeType(next);
                  const first = nodes.find((node) => node.scopeType === next);
                  setScopeId(first?.id ?? "");
                }}
              >
                {[...new Set(nodes.map((node) => node.scopeType))].map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-scope-id" className="block text-sm">
                Scope node
              </label>
              <select
                id="staff-scope-id"
                className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
                value={scopeId}
                onChange={(event) => setScopeId(event.target.value)}
              >
                {scopedNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>
        <div>
          <label htmlFor="staff-role-template" className="block text-sm font-medium">
            Optional role template
          </label>
          <select
            id="staff-role-template"
            className="mt-1 w-full max-w-md rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
            value={roleTemplateId}
            onChange={(event) => setRoleTemplateId(event.target.value)}
          >
            <option value="">None</option>
            {businessTemplates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
          disabled={disabled || !email.trim() || !legalName.trim()}
        >
          {loading ? "Saving…" : "Onboard staff"}
        </button>
        {message ? (
          <p className="text-sm" role="status">
            {message}
          </p>
        ) : null}
      </form>
    </section>
  );
}