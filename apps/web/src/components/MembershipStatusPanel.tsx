"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "./ToastProvider";

export interface MembershipRow {
  id: string;
  display_label: string;
  email: string | null;
  status: string;
  emailConfirmed?: boolean;
  invitedAt?: string | null;
}

export function MembershipStatusPanel({
  memberships,
  currentUserId,
}: {
  memberships: readonly MembershipRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [resending, setResending] = useState("");
  const [error, setError] = useState("");

  async function setStatus(row: MembershipRow, status: "active" | "suspended" | "revoked") {
    if (
      status === "revoked" &&
      !window.confirm(`Revoke ${row.display_label}'s access to this tenant?`)
    ) {
      return;
    }
    setBusy(row.id);
    setError("");
    try {
      const response = await fetch(
        `/api/bomi/organisation/directory/memberships/${encodeURIComponent(row.id)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          credentials: "same-origin",
          body: JSON.stringify({ status }),
        },
      );
      const body = (await response.json()) as { message?: string; status?: string };
      if (!response.ok) {
        setError(body.message ?? "The membership could not be changed.");
        return;
      }
      const summary =
        status === "active"
          ? `${row.display_label} was reactivated.`
          : `${row.display_label} is now ${status}. Access stops on the next request.`;
      toast.success(summary);
      router.refresh();
    } catch {
      setError("The membership could not be changed. No success is claimed.");
    } finally {
      setBusy("");
    }
  }

  async function resend(row: MembershipRow) {
    setResending(row.id);
    setError("");
    try {
      const response = await fetch(
        `/api/bomi/organisation/directory/memberships/${encodeURIComponent(row.id)}/resend-invite`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          credentials: "same-origin",
          body: "{}",
        },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "The invitation could not be resent.");
        return;
      }
      toast.success(body.message ?? "Invitation resent.");
      router.refresh();
    } catch {
      setError("The invitation could not be resent. No success is claimed.");
    } finally {
      setResending("");
    }
  }

  if (memberships.length === 0) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]">No tenant memberships are visible.</p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
        Suspension and revocation take effect on the next API request. You cannot change your own
        membership, and the last active tenant access administrator cannot be removed.
      </p>
      {error ? (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
              {["Member", "Status", "Action"].map((label) => (
                <th
                  key={label}
                  scope="col"
                  className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {memberships.map((row) => {
              const self = row.id === currentUserId;
              return (
                <tr key={row.id} className="border-b border-[var(--bomi-border)] last:border-0">
                  <td className="px-3 py-2.5">
                    <span className="block font-medium">{row.display_label}</span>
                    <span className="block text-xs text-[var(--bomi-text-muted)]">
                      {row.email ?? "No Auth user"}
                      {self ? " · your membership" : ""}
                    </span>
                    <span className="block text-xs text-[var(--bomi-text-muted)]">
                      {row.emailConfirmed
                        ? "Email confirmed"
                        : row.email
                          ? `Invitation pending${row.invitedAt ? ` · sent ${new Date(row.invitedAt).toLocaleDateString()}` : ""}`
                          : "No Auth user to resend to"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 capitalize">{row.status}</td>
                  <td className="px-3 py-2.5">
                    {self ? (
                      <span className="text-xs text-[var(--bomi-text-muted)]">
                        Cannot change your own membership
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {row.status === "active" && row.email && !row.emailConfirmed ? (
                          <button
                            type="button"
                            className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-xs"
                            disabled={resending === row.id || busy === row.id}
                            onClick={() => void resend(row)}
                          >
                            {resending === row.id ? "Resending…" : "Resend invitation"}
                          </button>
                        ) : null}
                        {row.status === "active" ? (
                          <>
                            <button
                              type="button"
                              className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-xs"
                              disabled={busy === row.id}
                              onClick={() => void setStatus(row, "suspended")}
                            >
                              Suspend
                            </button>
                            <button
                              type="button"
                              className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-xs"
                              disabled={busy === row.id}
                              onClick={() => void setStatus(row, "revoked")}
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-xs"
                            disabled={busy === row.id}
                            onClick={() => void setStatus(row, "active")}
                          >
                            Reactivate
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
