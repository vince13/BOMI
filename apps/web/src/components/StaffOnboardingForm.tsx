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
import { FormCard } from "./FormCard";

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
    <FormCard
      title="Add staff with login"
      description="Creates workforce + employment; optionally applies a business role template."
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="staff-email" className="block text-sm font-medium">
            Email *
          </label>
          <input
            id="staff-email"
            type="email"
            required
            className="bomi-input bomi-focus-ring max-w-md"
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
            className="bomi-input bomi-focus-ring max-w-md"
            value={legalName}
            onChange={(event) => setLegalName(event.target.value)}
          />
        </div>
        <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
          <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
            Organisational scope
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="staff-scope-type" className="block text-sm">
                Scope type
              </label>
              <select
                id="staff-scope-type"
                className="bomi-input bomi-focus-ring"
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
                className="bomi-input bomi-focus-ring"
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
            className="bomi-input bomi-focus-ring max-w-md"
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
          className="bomi-btn-primary bomi-focus-ring"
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
    </FormCard>
  );
}