"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "../ToastProvider";

interface Member {
  user_account_id: string;
  label: string;
}

interface Teammate {
  id: string;
  label: string;
}

export function FormMemberShare({
  formId,
  initialMembers,
  teammates,
}: {
  formId: string;
  initialMembers: readonly Member[];
  teammates: readonly Teammate[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [members, setMembers] = useState<Member[]>([...initialMembers]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const available = teammates.filter(
    (teammate) => !members.some((member) => member.user_account_id === teammate.id),
  );

  async function request(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(payload.message ?? "Sharing could not be updated.");
        return null;
      }
      return payload;
    } catch {
      setError("Sharing could not be updated.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function addMember() {
    if (!selected) return;
    const teammate = teammates.find((item) => item.id === selected);
    const result = await request(`/api/bomi/forms/${formId}/members`, {
      userAccountIds: [selected],
    });
    if (result) {
      if (teammate)
        setMembers((current) => [
          ...current,
          { user_account_id: teammate.id, label: teammate.label },
        ]);
      setSelected("");
      toast.success("Form shared read-only.");
      router.refresh();
    }
  }

  async function removeMember(memberId: string) {
    const result = await request(`/api/bomi/forms/${formId}/members/remove`, {
      userAccountIds: [memberId],
    });
    if (result) {
      setMembers((current) => current.filter((member) => member.user_account_id !== memberId));
      toast.success("Shared viewer removed.");
      router.refresh();
    }
  }

  return (
    <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Share with team</h2>
      <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
        Tagged team members can read this form and its history. They cannot edit, submit, review, or
        approve it. Only you, the creator, can change this list.
      </p>

      {available.length > 0 ? (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="min-w-0 flex-1 text-sm font-medium">
            <span className="sr-only">Team member</span>
            <select
              className="bomi-input bomi-focus-ring w-full"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <option value="">Choose a team member</option>
              {available.map((teammate) => (
                <option key={teammate.id} value={teammate.id}>
                  {teammate.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void addMember()}
            disabled={busy || !selected}
            className="bomi-btn-secondary bomi-focus-ring self-end disabled:opacity-50"
          >
            Share read-only
          </button>
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
          Every other active team member already has read-only access.
        </p>
      )}

      {members.length > 0 ? (
        <ul className="mt-4 divide-y divide-[var(--bomi-border)] border-t border-[var(--bomi-border)]">
          {members.map((member) => (
            <li
              key={member.user_account_id}
              className="flex items-center justify-between gap-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate">{member.label}</span>
              <button
                type="button"
                onClick={() => void removeMember(member.user_account_id)}
                disabled={busy}
                className="shrink-0 text-xs font-medium text-[var(--bomi-warn)] underline disabled:opacity-50"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
          No team member has been tagged yet.
        </p>
      )}

      {error ? (
        <p role="alert" className="mt-3 rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}
    </section>
  );
}
