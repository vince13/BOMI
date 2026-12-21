"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const STAGES = [
  "new",
  "under_review",
  "shortlisted",
  "interview",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
] as const;

async function sendJson(path: string, method: "POST" | "PATCH", body: unknown) {
  const response = await fetch(path, {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-bomi-request": "1",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? "The recruitment request could not be completed.");
  }
  return payload;
}

async function postJson(path: string, body: unknown) {
  return sendJson(path, "POST", body);
}

export function RecruitmentStageForm({
  applicationId,
  currentStage,
}: {
  applicationId: string;
  currentStage: string;
}) {
  const router = useRouter();
  const [stage, setStage] = useState(currentStage);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
          await postJson(`/api/bomi/recruitment/applications/${applicationId}/stage`, {
            stage,
            reason: reason.trim() || undefined,
          });
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Stage could not be updated.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="block text-sm">
        Recruitment stage
        <select
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          value={stage}
          onChange={(event) => setStage(event.target.value)}
        >
          {STAGES.map((value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Reason for rejection or withdrawal
        <input
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : "Update stage"}
      </button>
    </form>
  );
}

export function RecruitmentNoteForm({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [interviewOutcome, setInterviewOutcome] = useState("");
  const [offerDecision, setOfferDecision] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
          await postJson(`/api/bomi/recruitment/applications/${applicationId}/notes`, {
            note,
            interviewOutcome: interviewOutcome.trim() || undefined,
            offerDecision: offerDecision.trim() || undefined,
          });
          setNote("");
          setInterviewOutcome("");
          setOfferDecision("");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Note could not be saved.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="block text-sm">
        Internal note
        <textarea
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          required
        />
      </label>
      <label className="block text-sm">
        Interview outcome
        <input
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          value={interviewOutcome}
          onChange={(event) => setInterviewOutcome(event.target.value)}
        />
      </label>
      <label className="block text-sm">
        Offer decision
        <input
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          value={offerDecision}
          onChange={(event) => setOfferDecision(event.target.value)}
        />
      </label>
      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : "Add private note"}
      </button>
    </form>
  );
}

export function RecruitmentAssignForm({
  applicationId,
  reviewerUserAccountId,
}: {
  applicationId: string;
  reviewerUserAccountId: string;
}) {
  const router = useRouter();
  const [reviewer, setReviewer] = useState(reviewerUserAccountId);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
          await postJson(`/api/bomi/recruitment/applications/${applicationId}/assign`, {
            reviewerUserAccountId: reviewer.trim() || null,
          });
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Reviewer could not be assigned.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <label className="block text-sm">
        Responsible reviewer account ID
        <input
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          value={reviewer}
          onChange={(event) => setReviewer(event.target.value)}
          placeholder="Leave blank to unassign"
        />
      </label>
      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : "Assign reviewer"}
      </button>
    </form>
  );
}

export function RecruitmentDocumentDownload({
  applicationId,
  documentId,
  fileName,
}: {
  applicationId: string;
  documentId: string;
  fileName: string;
}) {
  const [error, setError] = useState("");

  return (
    <div className="space-y-1">
      <button
        type="button"
        className="text-sm font-semibold text-[var(--bomi-copper)]"
        onClick={async () => {
          setError("");
          try {
            const response = await fetch(
              `/api/bomi/recruitment/applications/${applicationId}/documents/${documentId}/download`,
              { headers: { accept: "application/json" } },
            );
            const payload = (await response.json().catch(() => null)) as
              | { url?: string; message?: string; public?: boolean }
              | null;
            if (!response.ok || !payload?.url || payload.public) {
              throw new Error(payload?.message ?? "The private document could not be opened.");
            }
            window.open(payload.url, "_blank", "noopener,noreferrer");
          } catch (err) {
            setError(err instanceof Error ? err.message : "The private document could not be opened.");
          }
        }}
      >
        Open private {fileName}
      </button>
      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
    </div>
  );
}

export function RecruitmentOpeningForm({
  businessId,
  openingId,
  initial,
}: {
  businessId: string;
  openingId?: string;
  initial?: {
    slug?: string;
    title?: string;
    departmentLabel?: string;
    employmentType?: string;
    workPattern?: string;
    locationLabel?: string;
    summary?: string;
    aboutRole?: string;
    reportsTo?: string;
    openingsCount?: number;
    status?: string;
    responsibilities?: string;
    requirements?: string;
    niceToHave?: string;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    slug: initial?.slug ?? "",
    title: initial?.title ?? "",
    departmentLabel: initial?.departmentLabel ?? "",
    employmentType: initial?.employmentType ?? "",
    workPattern: initial?.workPattern ?? "",
    locationLabel: initial?.locationLabel ?? "",
    summary: initial?.summary ?? "",
    aboutRole: initial?.aboutRole ?? "",
    reportsTo: initial?.reportsTo ?? "",
    openingsCount: String(initial?.openingsCount ?? 1),
    status: initial?.status ?? "draft",
    responsibilities: initial?.responsibilities ?? "",
    requirements: initial?.requirements ?? "",
    niceToHave: initial?.niceToHave ?? "",
  });

  function lines(value: string): string[] {
    return value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
          const payload = {
            title: form.title,
            departmentLabel: form.departmentLabel,
            employmentType: form.employmentType || undefined,
            workPattern: form.workPattern || undefined,
            locationLabel: form.locationLabel || undefined,
            summary: form.summary,
            aboutRole: form.aboutRole || undefined,
            reportsTo: form.reportsTo || undefined,
            openingsCount: Number(form.openingsCount),
            responsibilities: lines(form.responsibilities),
            requirements: lines(form.requirements),
            niceToHave: lines(form.niceToHave),
            ...(openingId ? { status: form.status } : { businessId, slug: form.slug }),
          };
          if (openingId) {
            await sendJson(`/api/bomi/recruitment/openings/${openingId}`, "PATCH", payload);
          } else {
            await postJson("/api/bomi/recruitment/openings", payload);
          }
          router.push("/management/recruitment/openings");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Opening could not be saved.");
        } finally {
          setSaving(false);
        }
      }}
    >
      {!openingId ? (
        <label className="block text-sm">
          Slug
          <input
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            value={form.slug}
            onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            required
          />
        </label>
      ) : null}
      {(
        [
          ["title", "Title"],
          ["departmentLabel", "Department"],
          ["employmentType", "Employment type"],
          ["workPattern", "Work pattern"],
          ["locationLabel", "Location"],
          ["reportsTo", "Reports to"],
          ["openingsCount", "Openings count"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="block text-sm">
          {label}
          <input
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            value={form[key]}
            onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
            required={key === "title" || key === "departmentLabel" || key === "openingsCount"}
          />
        </label>
      ))}
      <label className="block text-sm">
        Summary
        <textarea
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          rows={3}
          value={form.summary}
          onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))}
          required
        />
      </label>
      <label className="block text-sm">
        About the role
        <textarea
          className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
          rows={4}
          value={form.aboutRole}
          onChange={(event) => setForm((current) => ({ ...current, aboutRole: event.target.value }))}
        />
      </label>
      {(
        [
          ["responsibilities", "Responsibilities, one per line"],
          ["requirements", "Requirements, one per line"],
          ["niceToHave", "Helpful to have, one per line"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="block text-sm">
          {label}
          <textarea
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            rows={4}
            value={form[key]}
            onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
          />
        </label>
      ))}
      {openingId ? (
        <label className="block text-sm">
          Publication status
          <select
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            value={form.status}
            onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}
          >
            <option value="draft">Draft — not public</option>
            <option value="published">Published — public listing</option>
            <option value="closed">Closed — not accepting applications</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      ) : (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          New openings are saved as drafts. Publish only after the owner approves the live copy.
        </p>
      )}
      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : openingId ? "Save opening" : "Create draft opening"}
      </button>
    </form>
  );
}

export function RecruitmentHireForm({
  applicationId,
  legalName,
  email,
  scopeId,
  hired,
}: {
  applicationId: string;
  legalName: string;
  email: string;
  scopeId: string;
  hired: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(legalName);
  const [mail, setMail] = useState(email);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<string>("");

  if (!hired) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]">
        Mark the application hired before starting workforce onboarding. Hiring does not create a
        staff record.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        className="rounded-md border border-[var(--bomi-border)] px-4 py-2 text-sm font-semibold"
        onClick={async () => {
          setError("");
          try {
            const payload = (await postJson(
              `/api/bomi/recruitment/applications/${applicationId}/prepare-onboarding`,
              { confirmReviewed: true },
            )) as { suggested?: { legalName?: string; email?: string } };
            setName(payload.suggested?.legalName ?? name);
            setMail(payload.suggested?.email ?? mail);
            setDraft("Review the candidate details, then confirm onboarding. No workforce record is created until you confirm.");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Onboarding could not be prepared.");
          }
        }}
      >
        Prepare workforce onboarding
      </button>
      {draft ? <p className="text-sm text-[var(--bomi-text-muted)]">{draft}</p> : null}
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          setError("");
          try {
            await postJson(`/api/bomi/recruitment/applications/${applicationId}/confirm-onboarding`, {
              confirmReviewed: true,
              legalName: name,
              email: mail,
              scopeType: "business",
              scopeId,
            });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Onboarding could not be confirmed.");
          } finally {
            setSaving(false);
          }
        }}
      >
        <label className="block text-sm">
          Legal name
          <input
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm">
          Invitation email
          <input
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2"
            type="email"
            value={mail}
            onChange={(event) => setMail(event.target.value)}
            required
          />
        </label>
        {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
        >
          {saving ? "Confirming…" : "Confirm and start existing onboarding"}
        </button>
      </form>
    </div>
  );
}
