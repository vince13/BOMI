"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DAILY_EXPENSE_TEMPLATE_CODE,
  deriveTotals,
  type ExpenseVendor,
  type FormData,
  type FormRow,
  type FormSchema,
} from "../../lib/forms-schema";
import { DailyExpenseFields } from "./DailyExpenseFields";
import { FormFields } from "./FormFields";

type ApiError = { message?: string };

async function request(path: string, method: "PATCH" | "POST", body: unknown): Promise<FormRow> {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json", "x-bomi-request": "1" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const payload = (await response.json()) as FormRow & ApiError;
  if (!response.ok) throw new Error(payload.message ?? "The request was refused.");
  return payload;
}

export function FormWorkbench({
  form,
  schema,
  canSubmit,
  canApprove,
  vendors = [],
}: {
  form: FormRow;
  schema: FormSchema;
  canSubmit: boolean;
  canApprove: boolean;
  vendors?: readonly ExpenseVendor[];
}) {
  const router = useRouter();
  const [data, setData] = useState<FormData>(
    typeof form.data === "object" && form.data !== null ? (form.data as FormData) : {},
  );
  const [revision, setRevision] = useState(form.revision);
  const [reason, setReason] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [share, setShare] = useState<{ url: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const editable =
    canSubmit && (form.status === "draft" || form.status === "clarification_required");
  const reviewable = canApprove && ["submitted", "under_review"].includes(form.status);
  const shareable = canSubmit && ["draft", "clarification_required"].includes(form.status);
  const voidable = canApprove && form.status !== "void";

  function reset() {
    setError("");
    setMessage("");
  }

  async function run(action: () => Promise<FormRow>, success: string) {
    reset();
    setBusy(true);
    try {
      const updated = await action();
      setRevision(updated.revision);
      if (updated.data && typeof updated.data === "object") {
        setData(updated.data as FormData);
      }
      setMessage(success);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request was refused.");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const totals = deriveTotals(schema, data);
    void run(
      () =>
        request(`/api/bomi/forms/${form.id}`, "PATCH", {
          expectedRevision: revision,
          data,
          ...(Object.keys(totals).length > 0 ? { totals } : {}),
        }),
      "Draft saved.",
    );
  }

  function submitForApproval() {
    void run(
      () =>
        request(`/api/bomi/forms/${form.id}/submit`, "POST", {
          expectedRevision: revision,
        }),
      "Submitted for approval.",
    );
  }

  function review(decision: "approve" | "reject" | "request-clarification") {
    if (decision !== "approve" && !reason.trim()) {
      reset();
      setError("A reason is required to reject or request clarification.");
      return;
    }
    void run(
      () =>
        request(`/api/bomi/forms/${form.id}/${decision}`, "POST", {
          expectedRevision: revision,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      decision === "approve" ? "Approved." : "Decision recorded.",
    );
  }

  function voidForm() {
    if (!voidReason.trim()) {
      reset();
      setError("A reason is required to void a form.");
      return;
    }
    void run(
      () =>
        request(`/api/bomi/forms/${form.id}/void`, "POST", {
          expectedRevision: revision,
          reason: voidReason.trim(),
        }),
      "Form voided.",
    );
  }

  async function createShare() {
    reset();
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/forms/${form.id}/share`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ expiresInDays: 7 }),
        credentials: "same-origin",
      });
      const payload = (await response.json()) as {
        path?: string;
        expiresAt?: string;
        message?: string;
      };
      if (!response.ok || !payload.path) {
        setError(payload.message ?? "The link could not be created.");
        return;
      }
      setShare({
        url: `${window.location.origin}${payload.path}`,
        expiresAt: payload.expiresAt ?? "",
      });
      setMessage(
        "Link created. It expires in 7 days and stops working after the form is submitted.",
      );
    } catch {
      setError("The link could not be created.");
    } finally {
      setBusy(false);
    }
  }

  const whatsapp = share
    ? `https://wa.me/?text=${encodeURIComponent(`Please complete this form: ${share.url}`)}`
    : "";

  return (
    <div className="flex flex-col gap-8">
      {editable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          {form.template_code === DAILY_EXPENSE_TEMPLATE_CODE ? (
            <DailyExpenseFields schema={schema} data={data} onChange={setData} vendors={vendors} />
          ) : (
            <FormFields schema={schema} data={data} onChange={setData} />
          )}
          <div className="mt-6 flex flex-wrap gap-2 border-t border-[var(--bomi-border)] pt-4">
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              onClick={submitForApproval}
              disabled={busy}
              className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Submit for approval
            </button>
          </div>
        </section>
      ) : null}

      {reviewable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Review</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            You cannot review a form you submitted or created. A reason is required to reject or ask
            for clarification.
          </p>
          <label className="mt-4 block text-sm font-medium">
            Reason
            <textarea
              className="bomi-input bomi-focus-ring mt-1 min-h-20 w-full"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => review("approve")}
              disabled={busy}
              className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => review("request-clarification")}
              disabled={busy}
              className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
            >
              Request clarification
            </button>
            <button
              type="button"
              onClick={() => review("reject")}
              disabled={busy}
              className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </section>
      ) : null}

      {shareable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Share to fill</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Anyone with this link can fill the form on a phone without signing in. The link expires
            in 7 days, can be revoked by creating a new one, and stops working after submission.
          </p>
          <button
            type="button"
            onClick={createShare}
            disabled={busy}
            className="bomi-btn-secondary bomi-focus-ring mt-4 disabled:opacity-50"
          >
            {share ? "Create a new link" : "Create link"}
          </button>
          {share ? (
            <div className="mt-4 space-y-3 rounded border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
              <p className="break-all text-sm">
                <a href={share.url} className="underline" rel="noreferrer">
                  {share.url}
                </a>
              </p>
              <p className="text-xs text-[var(--bomi-text-muted)]">
                Expires {share.expiresAt || "in 7 days"}.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(share.url)}
                  className="bomi-btn-secondary bomi-focus-ring"
                >
                  Copy link
                </button>
                <a
                  href={whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  className="bomi-btn-secondary bomi-focus-ring"
                >
                  Share on WhatsApp
                </a>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {voidable ? (
        <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Void</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Voiding keeps the record and its history. Approved forms are never deleted.
          </p>
          <label className="mt-4 block text-sm font-medium">
            Reason
            <input
              className="bomi-input bomi-focus-ring mt-1 w-full"
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={voidForm}
            disabled={busy}
            className="bomi-btn-secondary bomi-focus-ring mt-4 disabled:opacity-50"
          >
            Void form
          </button>
        </section>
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
    </div>
  );
}
