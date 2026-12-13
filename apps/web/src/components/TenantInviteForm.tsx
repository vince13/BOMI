"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";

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
        email?: string;
        invited?: boolean;
      };
      if (!response.ok) {
        setMessage(result.message ?? "Invite failed.");
        return;
      }
      const target = result.email?.trim() || email.trim();
      const summary = result.invited
        ? `Invitation sent to ${target}. They will receive an email with a link to set their password; the account is linked to this tenant.`
        : `${target} already has a login. It is now linked to this tenant and no new email was sent – they can sign in with their existing password.`;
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
    <FormCard
      title="Invite tenant login"
      description="Sends a Supabase invitation when configured, or links an existing Auth user to this tenant."
    >
      <label htmlFor="tenant-invite-email" className="block text-sm font-medium">
        Email address
      </label>
      <input
        id="tenant-invite-email"
        type="email"
        className="bomi-input bomi-focus-ring max-w-md"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        disabled={loading}
      />
      <button
        type="button"
        className="bomi-btn-primary bomi-focus-ring mt-4"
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
    </FormCard>
  );
}
