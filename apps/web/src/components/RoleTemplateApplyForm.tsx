"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { EntityOption } from "../lib/entity-options";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";

export interface RoleTemplateSummary {
  id: string;
  label: string;
  description: string;
  scopeKind: "tenant" | "business";
  permissionCount: number;
  permissionCodes: string[];
}

export function RoleTemplateApplyForm({
  templates,
  userOptions,
  businessOptions,
}: {
  templates: readonly RoleTemplateSummary[];
  userOptions: readonly EntityOption[];
  businessOptions: readonly EntityOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [userId, setUserId] = useState(userOptions[0]?.id ?? "");
  const [businessId, setBusinessId] = useState(businessOptions[0]?.id ?? "");
  const [anchorBusinessId, setAnchorBusinessId] = useState(businessOptions[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const selected = useMemo(
    () => templates.find((template) => template.id === templateId),
    [templates, templateId],
  );
  const needsAnchor =
    selected?.scopeKind === "tenant" &&
    selected.permissionCodes.some((code) => code.startsWith("workforce."));

  async function apply() {
    if (!templateId || !userId) {
      setMessage("Choose a template and user.");
      return;
    }
    const scopeType = selected?.scopeKind === "tenant" ? "tenant" : "business";
    const scopeId = scopeType === "tenant" ? null : businessId;
    if (scopeType === "business" && !scopeId) {
      setMessage("Choose a business for this template.");
      return;
    }
    if (needsAnchor && !anchorBusinessId) {
      setMessage("Choose the business that workforce permissions should attach to.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/bomi/organisation/role-templates/${templateId}/apply`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          actorUserAccountId: userId,
          scopeType,
          scopeId,
          anchorBusinessScopeId: needsAnchor ? anchorBusinessId : null,
        }),
      });
      const result = (await response.json()) as {
        message?: string;
        inserted?: number;
        skipped?: number;
      };
      if (!response.ok) {
        setMessage(result.message ?? "Apply failed.");
        return;
      }
      const summary = `Applied template: ${result.inserted ?? 0} new grant(s), ${result.skipped ?? 0} already active.`;
      setMessage(summary);
      toast.success(summary);
      router.refresh();
    } catch {
      setMessage("Apply could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormCard
      title="Apply role template"
      description="Idempotent batch grants. Skips permissions already active. You cannot apply to your own account."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="role-template" className="block text-sm font-medium">
            Template
          </label>
          <select
            id="role-template"
            className="bomi-input bomi-focus-ring"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            disabled={templates.length === 0}
          >
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.label} ({template.permissionCount} permissions)
              </option>
            ))}
          </select>
          {selected ? (
            <p className="mt-2 text-sm text-[var(--bomi-muted)]">{selected.description}</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="role-template-user" className="block text-sm font-medium">
            User account
          </label>
          <select
            id="role-template-user"
            className="bomi-input bomi-focus-ring"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            {userOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        {selected?.scopeKind === "business" ? (
          <div>
            <label htmlFor="role-template-business" className="block text-sm font-medium">
              Business scope
            </label>
            <select
              id="role-template-business"
              className="bomi-input bomi-focus-ring"
              value={businessId}
              onChange={(event) => setBusinessId(event.target.value)}
            >
              {businessOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="self-end text-sm text-[var(--bomi-muted)]">Tenant-wide scope (no node).</p>
        )}
        {needsAnchor ? (
          <div className="sm:col-span-2">
            <label htmlFor="role-template-anchor" className="block text-sm font-medium">
              Business for workforce permissions
            </label>
            <select
              id="role-template-anchor"
              className="bomi-input bomi-focus-ring"
              value={anchorBusinessId}
              onChange={(event) => setAnchorBusinessId(event.target.value)}
            >
              <option value="">Choose business</option>
              {businessOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-[var(--bomi-muted)]">
              Workforce grants are stored at a business. You must administer access at that
              business.
            </p>
          </div>
        ) : null}
      </div>
      {selected && selected.permissionCodes.length > 0 ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer underline">Permission codes in this template</summary>
          <ul className="mt-2 list-inside list-disc font-mono text-xs">
            {selected.permissionCodes.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <button
        type="button"
        className="bomi-btn-primary bomi-focus-ring mt-4"
        disabled={loading || templates.length === 0 || userOptions.length === 0}
        onClick={() => void apply()}
      >
        {loading ? "Applying…" : "Apply template"}
      </button>
      {message ? (
        <p className="mt-3 text-sm" role="status">
          {message}
        </p>
      ) : null}
    </FormCard>
  );
}
