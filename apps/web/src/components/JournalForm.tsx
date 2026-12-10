"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice, NodeType } from "../lib/organisation.server";
import { EntityPicker } from "./EntityPicker";
import { RemoteEntityPicker } from "./RemoteEntityPicker";
interface Props {
  title: string;
  endpoint: string;
  nodes: readonly NodeChoice[];
  ordered?: boolean;
  orderedOrderOptions?: readonly EntityOption[];
  orderedIdField?: string;
  orderedEntityLabel?: string;
  ledgerAccountOptions?: readonly EntityOption[];
}
export function JournalForm({
  title,
  endpoint,
  nodes,
  ordered = false,
  orderedOrderOptions,
  orderedIdField = "orderId",
  orderedEntityLabel = "Service order",
  ledgerAccountOptions,
}: Props) {
  const router = useRouter();
  const [scopeType, setScopeType] = useState<NodeType>(nodes[0]?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const scoped = nodes.filter((node) => node.scopeType === scopeType);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setLoading(true);
    setError("");
    setMessage("");
    const amount = String(data.get("amount") ?? "");
    const body: Record<string, unknown> = {
      currencyCode: String(data.get("currencyCode") ?? "").toUpperCase(),
      lines: [
        { accountId: data.get("debitAccountId"), debit: amount, credit: "0" },
        { accountId: data.get("creditAccountId"), debit: "0", credit: amount },
      ],
    };
    if (ordered) body[orderedIdField] = data.get(orderedIdField);
    else {
      body.scopeType = scopeType;
      body.scopeId = scopeId;
    }
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "The ledger operation was refused.");
        return;
      }
      setMessage("Balanced record submitted; lists refreshed.");
      form.reset();
      router.refresh();
    } catch {
      setError("No success is claimed; operation unavailable.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <section
      className="mt-6 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
      data-testid={`form-${title}`}
    >
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">{title}</h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        {ordered ? (
          orderedOrderOptions?.length ? (
            <EntityPicker
              id="journal-ordered-entity"
              name={orderedIdField}
              label={orderedEntityLabel}
              required
              options={orderedOrderOptions}
            />
          ) : (
            <p role="status" className="text-sm text-[var(--bomi-text-muted)]">
              No records are listed for settlement yet. Complete the prior operational steps or
              check permissions on this scope.
            </p>
          )
        ) : (
          <fieldset className="grid gap-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">Scope</legend>
            <label>
              Scope type
              <select
                value={scopeType}
                onChange={(event) => {
                  const next = event.target.value as NodeType;
                  setScopeType(next);
                  setScopeId(nodes.find((node) => node.scopeType === next)?.id ?? "");
                }}
                className="bomi-input bomi-focus-ring"
              >
                {[...new Set(nodes.map((node) => node.scopeType))].map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label>
              Scope node
              <select
                value={scopeId}
                onChange={(event) => setScopeId(event.target.value)}
                className="bomi-input bomi-focus-ring"
              >
                {scoped.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Currency
            <input
              name="currencyCode"
              required
              pattern="[A-Za-z]{3}"
              className="bomi-input bomi-focus-ring"
            />
          </label>
          <label>
            Amount
            <input
              name="amount"
              required
              type="number"
              min="0.0001"
              step="0.0001"
              className="bomi-input bomi-focus-ring"
            />
          </label>
          {!ordered && scopeId ? (
            <>
              <RemoteEntityPicker
                id="journal-debit-account"
                name="debitAccountId"
                label="Debit account"
                required
                listKind="finance-ledger-accounts"
                scopeType={scopeType}
                scopeId={scopeId}
              />
              <RemoteEntityPicker
                id="journal-credit-account"
                name="creditAccountId"
                label="Credit account"
                required
                listKind="finance-ledger-accounts"
                scopeType={scopeType}
                scopeId={scopeId}
              />
            </>
          ) : ordered ? null : (
            <p role="status" className="col-span-2 text-sm text-[var(--bomi-text-muted)]">
              Choose scope above to search ledger accounts.
            </p>
          )}
          {ordered && ledgerAccountOptions?.length ? (
            <>
              <EntityPicker
                id="journal-debit-account"
                name="debitAccountId"
                label="Debit account"
                required
                options={ledgerAccountOptions}
              />
              <EntityPicker
                id="journal-credit-account"
                name="creditAccountId"
                label="Credit account"
                required
                options={ledgerAccountOptions}
              />
            </>
          ) : null}
        </div>
        {error && (
          <p role="alert" className="rounded bg-red-50 p-3 text-sm">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="rounded bg-green-50 p-3 text-sm" data-testid="form-success">
            {message}
          </p>
        )}
        <button
          disabled={
            loading ||
            (!ordered && !scopeId) ||
            (ordered && !orderedOrderOptions?.length) ||
            (ordered && !ledgerAccountOptions?.length)
          }
          className="bomi-btn-primary bomi-focus-ring"
        >
          {loading ? "Submitting…" : "Submit balanced entry"}
        </button>
      </form>
    </section>
  );
}
