"use client";

import { useState } from "react";
import { FormFields } from "./FormFields";
import type { FormData, FormSchema } from "../../lib/forms-schema";

export function PublicForm({
  token,
  title,
  schema,
  initialData,
  expiresAt,
}: {
  token: string;
  title: string;
  schema: FormSchema;
  initialData: FormData;
  expiresAt: string;
}) {
  const [data, setData] = useState<FormData>(initialData);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Enter your name so the business knows who filled this in.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/public/forms/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          data,
          submitterName: name.trim(),
          ...(phone.trim() ? { submitterPhone: phone.trim() } : {}),
        }),
        credentials: "same-origin",
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "The form could not be submitted.");
        return;
      }
      setDone(true);
    } catch {
      setError("The form could not be submitted. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--bomi-copper)]">
          BOMI
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[var(--bomi-ink)]">Submitted</h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Thank you. {title} has been sent for review. You can close this page. The link no longer
          works.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--bomi-copper)]">
          BOMI
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-[var(--bomi-ink)]">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Fill this in on your phone. It goes to the business for approval. The link expires{" "}
          {expiresAt ? new Date(expiresAt).toLocaleDateString() : "in 7 days"}.
        </p>
      </header>

      <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
        <FormFields schema={schema} data={data} onChange={setData} />
      </div>

      <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Your details</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Your name
            <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
              *
            </span>
            <input
              className="bomi-input bomi-focus-ring mt-1 w-full"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label className="block text-sm font-medium">
            Phone (optional)
            <input
              className="bomi-input bomi-focus-ring mt-1 w-full"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </label>
        </div>
        <p className="mt-3 text-xs text-[var(--bomi-text-muted)]">
          Your name and phone are stored with the form so the business knows who submitted it.
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-3 text-sm text-white disabled:opacity-50"
      >
        {busy ? "Submitting…" : "Submit form"}
      </button>
    </form>
  );
}
