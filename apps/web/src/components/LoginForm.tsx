"use client";
import { useState } from "react";

function readJwtExpiryUtc(token: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
      exp?: number;
    };
    if (typeof payload.exp !== "number") return null;
    return new Date(payload.exp * 1000).toISOString();
  } catch {
    return null;
  }
}

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [expHint, setExpHint] = useState<string | null>(null);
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
      const dest =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      window.location.assign(dest);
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
          onChange={(e) => setExpHint(readJwtExpiryUtc(e.target.value))}
        />
        <p className="mt-1 text-sm text-[var(--bomi-muted)]">
          HS256 operator token per{" "}
          <code className="text-xs">docs/operations/operator-authentication-runbook.md</code>. Session
          cookies are httpOnly; tokens are not sent to client-side API calls.
        </p>
        {expHint && (
          <p className="mt-1 text-sm text-[var(--bomi-muted)]">Token expires (UTC): {expHint}</p>
        )}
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
