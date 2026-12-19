"use client";

import Link from "next/link";
import { useState } from "react";
import { BomiBrand } from "../../../components/brand/BomiBrand";

export default function SetPasswordPage() {
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    setError("");
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/auth/invite/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password }),
      });
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "The password could not be set.");
        return;
      }
      setDone(true);
    } catch {
      setError("The invitation service is unavailable. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <BomiBrand href="/login" variant="login" className="mb-6" />
      <h1 className="bomi-display text-3xl font-semibold">Set your password</h1>
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        Choose a password for your BOMI account. This works for a new invitation and for a password
        reset.
      </p>
      {done ? (
        <div className="mt-8 space-y-4" role="status">
          <p className="rounded-md bg-green-50 p-3 text-sm text-green-900">
            Password set. You can now sign in.
          </p>
          <Link
            href="/login"
            className="inline-block rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <label className="block text-sm font-medium">
            New password
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium">
            Confirm password
            <input
              name="confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {loading ? "Saving…" : "Set password"}
          </button>
          <p className="text-sm">
            <Link href="/login" className="underline">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </main>
  );
}
