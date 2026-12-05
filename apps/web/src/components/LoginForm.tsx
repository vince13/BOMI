"use client";
import { useState } from "react";
export function LoginForm() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: data.get("token"), tenantId: data.get("tenantId") }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "Sign-in failed.");
        return;
      }
      window.location.assign("/");
    } catch {
      setError("Sign-in service is unavailable.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="tenantId" className="block font-medium">
          Authorised tenant UUID
        </label>
        <input
          id="tenantId"
          name="tenantId"
          required
          pattern="[0-9a-fA-F-]{36}"
          className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-3 py-2"
        />
      </div>
      <div>
        <label htmlFor="token" className="block font-medium">
          Bearer access token
        </label>
        <input
          id="token"
          name="token"
          required
          type="password"
          autoComplete="off"
          className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-3 py-2"
        />
        <p className="mt-1 text-sm text-[var(--bomi-muted)]">
          Existing HS256 token; no token is stored in the browser or exposed to client-side API
          calls.
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      <button
        disabled={loading}
        className="rounded bg-[var(--bomi-ink)] px-4 py-2 text-white disabled:opacity-60"
        type="submit"
      >
        {loading ? "Checking authorised session…" : "Sign in"}
      </button>
    </form>
  );
}
