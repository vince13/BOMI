"use client";

import { useState } from "react";

export function RegisterForm() {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    const data = new FormData(e.currentTarget);
    const body = {
      fullName: String(data.get("fullName") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { message?: string; code?: string };
      if (!res.ok) {
        setError(json.message ?? "Registration is not available yet.");
        return;
      }
      setMessage(json.message ?? "Check your email to verify your account.");
    } catch {
      setError("Registration service is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <label className="block text-sm font-medium">
        Full name
        <input
          name="fullName"
          required
          autoComplete="name"
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
        />
      </label>
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
        />
      </label>
      <p className="text-xs text-[var(--bomi-text-muted)]">
        Hosted Supabase Auth activation requires owner-approved staging configuration. This form
        exercises the contract only until then.
      </p>
      {error ? (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded bg-green-50 p-2 text-sm text-green-900">
          {message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={loading}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}