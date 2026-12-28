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
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const available = teammates.filter(
    (teammate) => !members.some((member) => member.user_account_id === teammate.id),
  );

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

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

  async function addMembers() {
    if (selected.length === 0) return;
    const chosen = available.filter((teammate) => selected.includes(teammate.id));
    const result = await request(`/api/bomi/forms/${formId}/members`, {
      userAccountIds: chosen.map((teammate) => teammate.id),
    });
    if (result) {
      setMembers((current) => [
        ...current,
        ...chosen
          .filter((teammate) => !current.some((member) => member.user_account_id === teammate.id))
          .map((teammate) => ({ user_account_id: teammate.id, label: teammate.label })),
      ]);
      setSelected([]);
      toast.success(
        chosen.length === 1
          ? "Form shared read-only."
          : `Form shared read-only with ${chosen.length} team members.`,
      );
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
        Tagged team members can read this form and its history on{" "}
        <span className="font-medium text-[var(--bomi-ink)]">Forms</span> when they sign in to this
        organisation. BOMI does not send email or SMS for this — they need to open the Forms
        register themselves. Shared viewers cannot edit, submit, review, or approve. Only you, the
        creator, can change this list.
      </p>

      {available.length > 0 ? (
        <div className="mt-4 space-y-3">
          <fieldset className="min-w-0">
            <legend className="text-sm font-medium text-[var(--bomi-ink)]">
              Choose one or more team members
            </legend>
            <ul className="mt-2 max-h-56 divide-y divide-[var(--bomi-border)] overflow-y-auto rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)]">
              {available.map((teammate) => {
                const checked = selected.includes(teammate.id);
                return (
                  <li key={teammate.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-[var(--bomi-surface)]">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={checked}
                        onChange={() => toggle(teammate.id)}
                      />
                      <span className="min-w-0 truncate">{teammate.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          <button
            type="button"
            onClick={() => void addMembers()}
            disabled={busy || selected.length === 0}
            className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
          >
            {selected.length > 1 ? `Share with ${selected.length} people` : "Share read-only"}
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
