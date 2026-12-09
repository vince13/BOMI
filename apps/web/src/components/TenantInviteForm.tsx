"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./ToastProvider";

export function TenantInviteForm() {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function invite() {
    if (!email.trim()) return;
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/bomi/organisation/directory/tenant-invites", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = (await response.json()) as {
        message?: string;
        userAccountId?: string;
        invited?: boolean;
      };
      if (!response.ok) {
        setMessage(result.message ?? "Invite failed.");
        return;
      }
      const summary = result.invited
        ? `Invitation sent. User account ${result.userAccountId ?? ""} is active in this tenant.`
        : `Existing login linked. User account ${result.userAccountId ?? ""} is active in this tenant.`;
      setMessage(summary);
      toast.success(summary);
      setEmail("");
      router.refresh();
    } catch {
      setMessage("Invite could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-lg font-semibold">Invite tenant login</h2>
      <p className="mt-1 text-sm text-[var(--bomi-muted)]">
        Sends a Supabase invitation email when configured, or attaches an existing Auth user.
        Creates <span className="font-mono">user_accounts</span> + active{" "}
        <span className="font-mono">tenant_memberships</span> (migration 0020 required).
      </p>
      <label htmlFor="tenant-invite-email" className="mt-4 block text-sm font-medium">
        Email address
      </label>
      <input
        id="tenant-invite-email"
        type="email"
        className="mt-1 w-full max-w-md rounded border border-[var(--bomi-line)] px-2 py-2 text-sm"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={loading}
      />
      <button
        type="button"
        className="mt-4 rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
        disabled={loading || !email.trim()}
        onClick={() => void invite()}
      >
        {loading ? "Sending…" : "Send invite"}
      </button>
      {message ? (
        <p className="mt-3 text-sm" role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}