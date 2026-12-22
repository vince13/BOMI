"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export type RecruitmentCollaborator = {
  user_account_id: string;
  display_name: string;
  can_review: boolean;
  can_observe: boolean;
  permission_summary: string;
};

export type ApplicationParticipant = {
  user_account_id: string;
  participant_role: string;
  display_name: string;
};

async function postJson(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-bomi-request": "1",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? "Participants could not be saved.");
  }
}

function selectedIds(participants: ApplicationParticipant[], role: string): Set<string> {
  return new Set(
    participants.filter((row) => row.participant_role === role).map((row) => row.user_account_id),
  );
}

export function RecruitmentParticipantsForm({
  applicationId,
  collaborators,
  participants,
}: {
  applicationId: string;
  collaborators: RecruitmentCollaborator[];
  participants: ApplicationParticipant[];
}) {
  const router = useRouter();
  const [reviewers, setReviewers] = useState(() => selectedIds(participants, "reviewer"));
  const [observers, setObservers] = useState(() => selectedIds(participants, "observer"));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const reviewerOptions = useMemo(
    () => collaborators.filter((person) => person.can_review),
    [collaborators],
  );
  const observerOptions = useMemo(
    () => collaborators.filter((person) => person.can_observe),
    [collaborators],
  );

  function toggleReviewer(userAccountId: string) {
    setReviewers((current) => {
      const next = new Set(current);
      if (next.has(userAccountId)) next.delete(userAccountId);
      else next.add(userAccountId);
      return next;
    });
    setObservers((current) => {
      const next = new Set(current);
      next.delete(userAccountId);
      return next;
    });
  }

  function toggleObserver(userAccountId: string) {
    if (reviewers.has(userAccountId)) return;
    setObservers((current) => {
      const next = new Set(current);
      if (next.has(userAccountId)) next.delete(userAccountId);
      else next.add(userAccountId);
      return next;
    });
  }

  return (
    <form
      className="space-y-6"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
          await postJson(`/api/bomi/recruitment/applications/${applicationId}/assign`, {
            reviewers: [...reviewers],
            observers: [...observers],
          });
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Participants could not be saved.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Responsible reviewers</h3>
          <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
            People with recruitment.manage or recruitment.hire who may work this application —
            change stage, add notes, and run interviews.
          </p>
        </div>
        {reviewerOptions.length === 0 ? (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            No recruitment reviewers are granted at this business yet.
          </p>
        ) : (
          <ul className="space-y-2 rounded-md border border-[var(--bomi-border)] p-3">
            {reviewerOptions.map((person) => (
              <li key={person.user_account_id}>
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={reviewers.has(person.user_account_id)}
                    onChange={() => toggleReviewer(person.user_account_id)}
                  />
                  <span>
                    <span className="font-semibold">{person.display_name}</span>
                    <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                      {person.permission_summary}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold">Follow the hiring process</h3>
          <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
            Owners and managers with recruitment.read can follow progress without changing the
            application. They see the same private record but cannot move stages or add assessment
            notes unless they are also reviewers.
          </p>
        </div>
        {observerOptions.length === 0 ? (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            No followers with recruitment.read are available at this business.
          </p>
        ) : (
          <ul className="space-y-2 rounded-md border border-[var(--bomi-border)] p-3">
            {observerOptions.map((person) => {
              const isReviewer = reviewers.has(person.user_account_id);
              return (
                <li key={person.user_account_id}>
                  <label
                    className={`flex items-start gap-3 text-sm ${isReviewer ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      disabled={isReviewer}
                      checked={isReviewer || observers.has(person.user_account_id)}
                      onChange={() => toggleObserver(person.user_account_id)}
                    />
                    <span>
                      <span className="font-semibold">{person.display_name}</span>
                      <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                        {isReviewer ? "Already a responsible reviewer" : person.permission_summary}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : "Save reviewers and followers"}
      </button>
    </form>
  );
}

export function RecruitmentParticipantsSummary({
  participants,
}: {
  participants: ApplicationParticipant[];
}) {
  const reviewers = participants.filter((row) => row.participant_role === "reviewer");
  const observers = participants.filter((row) => row.participant_role === "observer");
  return (
    <dl className="grid gap-4 sm:grid-cols-2 text-sm">
      <div>
        <dt className="text-[var(--bomi-text-muted)]">Responsible reviewers</dt>
        <dd className="mt-1 font-semibold">
          {reviewers.length === 0
            ? "Unassigned"
            : reviewers.map((row) => row.display_name).join(", ")}
        </dd>
      </div>
      <div>
        <dt className="text-[var(--bomi-text-muted)]">Following the process</dt>
        <dd className="mt-1 font-semibold">
          {observers.length === 0
            ? "None selected"
            : observers.map((row) => row.display_name).join(", ")}
        </dd>
      </div>
    </dl>
  );
}