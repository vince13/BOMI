"use client";

import Link from "next/link";

/** Customer email/password sign-in — enabled when Supabase Auth is approved on staging. */
export function CustomerLoginPanel() {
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
          placeholder="Available when staging Auth is approved"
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
        Email sign-in (staging Auth not enabled)
      </button>
      <p className="text-xs text-[var(--bomi-text-muted)]">
        See{" "}
        <code className="text-[0.7rem]">docs/architecture/BOMI-LOGIN-CUSTOMER-AUTH-PATH-001.md</code>.
        Registration remains off until{" "}
        <code className="text-[0.7rem]">BOMI_REGISTRATION_ENABLED</code> and owner approval.
      </p>
      <p className="text-sm">
        <Link href="/register" className="underline">
          Create an account
        </Link>{" "}
        (when enabled)
      </p>
    </div>
  );
}