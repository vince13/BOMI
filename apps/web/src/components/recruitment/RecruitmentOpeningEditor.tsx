"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

const STATUSES = [
  { value: "draft", label: "Draft — not public" },
  { value: "published", label: "Published — public listing" },
  { value: "paused", label: "Paused — hidden from the public page" },
  { value: "closed", label: "Closed — not accepting applications" },
  { value: "archived", label: "Archived" },
] as const;

type OpeningFormState = {
  slug: string;
  title: string;
  departmentLabel: string;
  employmentType: string;
  workPattern: string;
  locationLabel: string;
  salaryLabel: string;
  summary: string;
  description: string;
  aboutRole: string;
  reportsTo: string;
  openingsCount: string;
  applicationDeadline: string;
  status: string;
  responsibilities: string;
  requirements: string;
  experienceRequirements: string;
  skills: string;
  niceToHave: string;
};

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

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
  const payload = (await response.json().catch(() => null)) as
    | { id?: string; message?: string }
    | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? "The vacancy could not be saved.");
  }
  return payload;
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-[var(--bomi-ink)]">{label}</span>
      {hint ? <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">{hint}</span> : null}
      <div className="mt-1">{children}</div>
    </label>
  );
}

const inputClass =
  "w-full rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2 text-sm";

export function RecruitmentOpeningEditor({
  businessId,
  openingId,
  publicBaseUrl,
  initial,
}: {
  businessId: string;
  openingId?: string;
  publicBaseUrl?: string;
  initial?: Partial<OpeningFormState> & { openingsCount?: number | string };
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<OpeningFormState>({
    slug: initial?.slug ?? "",
    title: initial?.title ?? "",
    departmentLabel: initial?.departmentLabel ?? "",
    employmentType: initial?.employmentType ?? "",
    workPattern: initial?.workPattern ?? "",
    locationLabel: initial?.locationLabel ?? "",
    salaryLabel: initial?.salaryLabel ?? "",
    summary: initial?.summary ?? "",
    description: initial?.description ?? "",
    aboutRole: initial?.aboutRole ?? "",
    reportsTo: initial?.reportsTo ?? "",
    openingsCount: String(initial?.openingsCount ?? 1),
    applicationDeadline: initial?.applicationDeadline ?? "",
    status: initial?.status ?? "draft",
    responsibilities: initial?.responsibilities ?? "",
    requirements: initial?.requirements ?? "",
    experienceRequirements: initial?.experienceRequirements ?? "",
    skills: initial?.skills ?? "",
    niceToHave: initial?.niceToHave ?? "",
  });

  const previewUrl = useMemo(() => {
    if (!publicBaseUrl || !form.slug) return null;
    return `${publicBaseUrl.replace(/\/$/, "")}/careers/${form.slug}`;
  }, [form.slug, publicBaseUrl]);

  function update<K extends keyof OpeningFormState>(key: K, value: OpeningFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(nextStatus?: string) {
    setSaving(true);
    setError("");
    try {
      const payload = {
        slug: form.slug || slugify(form.title),
        title: form.title,
        departmentLabel: form.departmentLabel,
        employmentType: form.employmentType || undefined,
        workPattern: form.workPattern || undefined,
        locationLabel: form.locationLabel || undefined,
        salaryLabel: form.salaryLabel || undefined,
        summary: form.summary,
        description: form.description || undefined,
        aboutRole: form.aboutRole || undefined,
        reportsTo: form.reportsTo || undefined,
        openingsCount: Number(form.openingsCount),
        applicationDeadline: form.applicationDeadline || null,
        responsibilities: lines(form.responsibilities),
        requirements: lines(form.requirements),
        experienceRequirements: lines(form.experienceRequirements),
        skills: lines(form.skills),
        niceToHave: lines(form.niceToHave),
        ...(openingId
          ? { status: nextStatus ?? form.status }
          : { businessId }),
      };
      if (openingId) {
        await sendJson(`/api/bomi/recruitment/openings/${openingId}`, "PATCH", payload);
        if (nextStatus) update("status", nextStatus);
        router.refresh();
      } else {
        const created = await sendJson("/api/bomi/recruitment/openings", "POST", payload);
        router.push(
          created?.id
            ? `/management/recruitment/openings/${created.id}`
            : "/management/recruitment/openings",
        );
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "The vacancy could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-8"
      onSubmit={async (event) => {
        event.preventDefault();
        await save();
      }}
    >
      <section className="space-y-4">
        <h2 className="text-base font-semibold">Basic information</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Job title">
            <input
              className={inputClass}
              value={form.title}
              onChange={(event) => {
                const title = event.target.value;
                setForm((current) => ({
                  ...current,
                  title,
                  slug: openingId || current.slug ? current.slug : slugify(title),
                }));
              }}
              required
            />
          </Field>
          <Field label="URL slug" hint="Used in the public careers address. Lowercase letters, numbers and dashes.">
            <input
              className={inputClass}
              value={form.slug}
              onChange={(event) => update("slug", event.target.value)}
              required
            />
          </Field>
          <Field label="Department or business function">
            <input
              className={inputClass}
              value={form.departmentLabel}
              onChange={(event) => update("departmentLabel", event.target.value)}
              required
            />
          </Field>
          <Field label="Reports to" hint="Leave blank if this is still awaiting confirmation.">
            <input
              className={inputClass}
              value={form.reportsTo}
              onChange={(event) => update("reportsTo", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Job summary">
          <textarea
            className={inputClass}
            rows={3}
            value={form.summary}
            onChange={(event) => update("summary", event.target.value)}
            required
          />
        </Field>
        <Field label="Full description">
          <textarea
            className={inputClass}
            rows={5}
            value={form.description}
            onChange={(event) => update("description", event.target.value)}
          />
        </Field>
        <Field label="About the role">
          <textarea
            className={inputClass}
            rows={5}
            value={form.aboutRole}
            onChange={(event) => update("aboutRole", event.target.value)}
          />
        </Field>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Role specifications</h2>
        <Field label="Responsibilities" hint="One item per line.">
          <textarea
            className={inputClass}
            rows={6}
            value={form.responsibilities}
            onChange={(event) => update("responsibilities", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Required qualifications" hint="One item per line.">
            <textarea
              className={inputClass}
              rows={6}
              value={form.requirements}
              onChange={(event) => update("requirements", event.target.value)}
            />
          </Field>
          <Field label="Helpful qualifications" hint="One item per line. Leave blank if none are confirmed.">
            <textarea
              className={inputClass}
              rows={6}
              value={form.niceToHave}
              onChange={(event) => update("niceToHave", event.target.value)}
            />
          </Field>
          <Field label="Experience requirements" hint="One item per line. Leave blank if unconfirmed.">
            <textarea
              className={inputClass}
              rows={4}
              value={form.experienceRequirements}
              onChange={(event) => update("experienceRequirements", event.target.value)}
            />
          </Field>
          <Field label="Skills" hint="One item per line. Leave blank if unconfirmed.">
            <textarea
              className={inputClass}
              rows={4}
              value={form.skills}
              onChange={(event) => update("skills", event.target.value)}
            />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">Employment information</h2>
        <p className="text-sm text-[var(--bomi-text-muted)]">
          Leave a field blank if the detail is not yet confirmed. Do not enter unapproved salaries or hours.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Employment type">
            <input
              className={inputClass}
              value={form.employmentType}
              onChange={(event) => update("employmentType", event.target.value)}
            />
          </Field>
          <Field label="Working hours or shift arrangements">
            <input
              className={inputClass}
              value={form.workPattern}
              onChange={(event) => update("workPattern", event.target.value)}
            />
          </Field>
          <Field label="Work location">
            <input
              className={inputClass}
              value={form.locationLabel}
              onChange={(event) => update("locationLabel", event.target.value)}
            />
          </Field>
          <Field label="Salary or compensation" hint="Only enter compensation after it is approved.">
            <input
              className={inputClass}
              value={form.salaryLabel}
              onChange={(event) => update("salaryLabel", event.target.value)}
              placeholder="Awaiting confirmation"
            />
          </Field>
          <Field label="Number of openings">
            <input
              className={inputClass}
              type="number"
              min={1}
              max={50}
              value={form.openingsCount}
              onChange={(event) => update("openingsCount", event.target.value)}
              required
            />
          </Field>
          <Field label="Application deadline" hint="Optional. A passed deadline hides the vacancy from the public page.">
            <input
              className={inputClass}
              type="date"
              value={form.applicationDeadline}
              onChange={(event) => update("applicationDeadline", event.target.value)}
            />
          </Field>
        </div>
      </section>

      {openingId ? (
        <section className="space-y-4">
          <h2 className="text-base font-semibold">Publication controls</h2>
          {form.status === "published" ? (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
              This vacancy is <strong>published</strong> and listed on the D Sams careers website.
              {previewUrl ? (
                <>
                  {" "}
                  <a href={previewUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                    Open public listing
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          <Field label="Opening status">
            <select
              className={inputClass}
              value={form.status}
              onChange={(event) => update("status", event.target.value)}
            >
              {STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm font-semibold"
              onClick={() => save("published")}
              disabled={saving}
            >
              Publish
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm font-semibold"
              onClick={() => save("draft")}
              disabled={saving}
            >
              Unpublish
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm font-semibold"
              onClick={() => save("paused")}
              disabled={saving}
            >
              Pause
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm font-semibold"
              onClick={() => save(form.status === "closed" ? "published" : "closed")}
              disabled={saving}
            >
              {form.status === "closed" ? "Reopen" : "Close"}
            </button>
            {previewUrl ? (
              <a
                href={previewUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm font-semibold text-[var(--bomi-copper)]"
              >
                Preview public listing
              </a>
            ) : null}
          </div>
        </section>
      ) : (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          New vacancies are saved as drafts. Publish them from the vacancy editor when the listing is ready.
        </p>
      )}

      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm font-semibold text-white"
      >
        {saving ? "Saving…" : openingId ? "Save changes" : "Create draft vacancy"}
      </button>
    </form>
  );
}
