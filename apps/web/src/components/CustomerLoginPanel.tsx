"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type TenantChoice = { tenantId: string; legalName: string };

export function CustomerLoginPanel({
  enabled,
  registrationEnabled = false,
}: {
  enabled: boolean;
  registrationEnabled?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tenants, setTenants] = useState<TenantChoice[] | null>(null);

  if (!enabled) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[var(--bomi-text-muted)]">
          Sign in with the email and password for your organisation. BOMI discovers your authorised
          tenants after authentication — you never enter tenant or account IDs here.
        </p>
        <label className="block text-sm font-medium">
          Email
          <input
            type="email"
            disabled
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 opacity-60"
            placeholder="Configure BOMI_CUSTOMER_AUTH_ENABLED and SUPABASE_ANON_KEY"
          />
        </label>
        <label className="block text-sm font-medium">
          Password
          <input
            type="password"
            disabled
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 opacity-60"
          />
        </label>
        <button
          type="button"
          disabled
          className="w-full rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-medium text-[#f4f1ea] opacity-50"
        >
          Email sign-in not enabled on this host
        </button>
        {registrationEnabled ? (
          <p className="text-sm">
            <Link href="/register" className="underline">
              Create an account
            </Link>
          </p>
        ) : (
          <p className="text-xs text-[var(--bomi-text-muted)]">
            New accounts are provisioned by your organisation administrator — self-service
            registration is not enabled on this environment.
          </p>
        )}
        <p className="text-xs text-[var(--bomi-text-muted)]">
          Engineering verification: use{" "}
          <Link href="/login?mode=operator" className="underline">
            operator assurance
          </Link>{" "}
          (not for customers).
        </p>
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/customer/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = (await response.json()) as {
        code?: string;
        message?: string;
        tenants?: TenantChoice[];
      };
      if (response.status === 201) {
        router.push("/");
        router.refresh();
        return;
      }
      if (body.code === "tenant_selection_required" && body.tenants?.length) {
        setTenants(body.tenants);
        setError(body.message ?? "Select an organisation.");
        return;
      }
      setError(body.message ?? "Sign-in failed.");
    } catch {
      setError("Sign-in service is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  async function pickTenant(tenantId: string) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/customer/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, tenantId }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "Could not open session.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Sign-in service is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  if (tenants && tenants.length > 1) {
    return (
      <div className="space-y-4">
        <p className="text-sm">Choose the organisation for this session:</p>
        <ul className="space-y-2">
          {tenants.map((t) => (
            <li key={t.tenantId}>
              <button
                type="button"
                disabled={loading}
                data-testid={`tenant-choice-${t.tenantId}`}
                className="w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 text-left text-sm hover:bg-[var(--bomi-surface)]"
                onClick={() => pickTenant(t.tenantId)}
              >
                <span className="font-medium">{t.legalName}</span>
              </button>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <p className="text-sm text-[var(--bomi-text-muted)]">
        Sign in with your organisation email. Tenant selection appears only when you belong to more
        than one organisation.
      </p>
      <label className="block text-sm font-medium">
        Email
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-medium text-[#f4f1ea] disabled:opacity-60"
      >
        {loading ? "Signing in…" : "Sign in"}
      </button>
      {registrationEnabled ? (
        <p className="text-sm">
          <Link href="/register" className="underline">
            Create an account
          </Link>
        </p>
      ) : (
        <p className="text-xs text-[var(--bomi-text-muted)]">
          Accounts are created by your organisation administrator. Self-service registration is not
          available here.
        </p>
      )}
      <p className="text-xs text-[var(--bomi-text-muted)]">
        <Link href="/login?mode=operator" className="underline">
          Operator assurance
        </Link>{" "}
        for engineering verification only.
      </p>
    </form>
  );
}