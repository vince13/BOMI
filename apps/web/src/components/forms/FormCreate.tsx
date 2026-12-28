"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { NodeChoice } from "../../lib/organisation.server";

function localDateString(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function FormCreate({
  templates,
  nodes,
  tenantAllowed = false,
}: {
  templates: readonly { code: string; title: string; version: number }[];
  nodes: readonly NodeChoice[];
  tenantAllowed?: boolean;
}) {
  const router = useRouter();
  const [templateCode, setTemplateCode] = useState(templates[0]?.code ?? "");
  const [scopeKey, setScopeKey] = useState(
    tenantAllowed ? "tenant:" : nodes[0] ? `${nodes[0].scopeType}:${nodes[0].id}` : "",
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [purchaseDate, setPurchaseDate] = useState(localDateString());
  const [existingFormId, setExistingFormId] = useState<string | null>(null);
  const [existingFormStatus, setExistingFormStatus] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setExistingFormId(null);
    setExistingFormStatus(null);
    if (!templateCode || !scopeKey) {
      setError("Select a template and a scope.");
      return;
    }
    const [scopeType, scopeId] = scopeKey.split(":");
    setLoading(true);
    try {
      if (templateCode === "daily_expense") {
        if (!purchaseDate) {
          setError("Choose the purchase date.");
          return;
        }
        const check = await fetch(
          `/api/bomi/forms/daily-expense/date?purchaseDate=${encodeURIComponent(purchaseDate)}`,
          { credentials: "same-origin" },
        );
        const checkBody = (await check.json().catch(() => ({}))) as {
          exists?: boolean;
          id?: string | null;
          status?: string | null;
          message?: string;
        };
        if (!check.ok) {
          setError(checkBody.message ?? "The date could not be checked.");
          return;
        }
        if (checkBody.exists && checkBody.id) {
          setExistingFormId(checkBody.id);
          setExistingFormStatus(checkBody.status ?? null);
          const status = checkBody.status;
          const hint =
            status === "approved"
              ? "It is approved and locked, so a second form for this date is not allowed."
              : status === "submitted" || status === "under_review"
                ? "It is awaiting review. Ask the reviewer to return it if a line must be added."
                : status === "rejected"
                  ? "It was rejected. Void it before creating another form for this date."
                  : "Open it and add a line instead of creating a new form.";
          setError(`A daily expense form already exists for this date. ${hint}`);
          return;
        }
      }
      const response = await fetch("/api/bomi/forms", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          templateCode,
          scopeType,
          scopeId: scopeType === "tenant" ? null : scopeId,
          data: templateCode === "daily_expense" ? { purchaseDate } : {},
        }),
        credentials: "same-origin",
      });
      const body = (await response.json()) as { id?: string; message?: string };
      if (!response.ok || !body.id) {
        setError(body.message ?? "The form could not be created.");
        return;
      }
      setMessage("Draft created. Opening it now…");
      router.push(`/forms/${body.id}`);
      router.refresh();
    } catch {
      setError("The form could not be created. No record was saved.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5"
      data-testid="form-create"
    >
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Start a form</h2>
      <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
        Creates a draft. Nothing counts until it is approved.
      </p>
      {templateCode === "daily_expense" ? (
        <div className="mt-3 space-y-3">
          <p className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm text-[var(--bomi-text-muted)]">
            One daily expense form per person per purchase day. Today and past dates are allowed so
            earlier purchases can be recorded. If a date already has a form, open it and add a line
            instead. After submit you can no longer change the purchase date; a paid row locks
            immediately.
          </p>
          <label className="block max-w-xs text-sm font-medium">
            Purchase date
            <input
              className="bomi-input bomi-focus-ring mt-1 w-full"
              type="date"
              value={purchaseDate}
              max={localDateString()}
              required
              onChange={(event) => {
                setPurchaseDate(event.target.value);
                setExistingFormId(null);
                setExistingFormStatus(null);
                setError("");
              }}
            />
          </label>
        </div>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Template
          <select
            className="bomi-input bomi-focus-ring mt-1 w-full"
            value={templateCode}
            onChange={(event) => {
              setTemplateCode(event.target.value);
              setExistingFormId(null);
              setExistingFormStatus(null);
              setError("");
              setMessage("");
            }}
            required
          >
            {templates.map((template) => (
              <option key={template.code} value={template.code}>
                {template.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Scope
          <select
            className="bomi-input bomi-focus-ring mt-1 w-full"
            value={scopeKey}
            onChange={(event) => setScopeKey(event.target.value)}
            required
          >
            {tenantAllowed ? <option value="tenant:">Tenant · whole business</option> : null}
            {nodes.map((node) => (
              <option key={`${node.scopeType}:${node.id}`} value={`${node.scopeType}:${node.id}`}>
                {node.scopeType.replaceAll("_", " ")} · {node.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <div role="alert" className="mt-3 rounded bg-red-50 p-2 text-sm text-red-900">
          <p>{error}</p>
          {existingFormId ? (
            <Link
              href={`/forms/${existingFormId}`}
              className="mt-2 inline-block font-medium underline"
            >
              {existingFormStatus === "approved"
                ? "View the approved form"
                : "Open the existing form"}
            </Link>
          ) : null}
        </div>
      ) : null}
      {message ? (
        <p role="status" className="mt-3 rounded bg-green-50 p-2 text-sm">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={loading || templates.length === 0 || (!tenantAllowed && nodes.length === 0)}
        className="mt-4 rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? "Creating…" : "Create draft"}
      </button>
      {templates.length === 0 || (!tenantAllowed && nodes.length === 0) ? (
        <p className="mt-3 text-xs text-[var(--bomi-text-muted)]">
          A template and at least one organisation scope are required.
        </p>
      ) : null}
    </form>
  );
}
