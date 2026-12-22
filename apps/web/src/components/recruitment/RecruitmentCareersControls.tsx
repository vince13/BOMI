"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type SettingsState = {
  publicIntakeEnabled: boolean;
  testIntakeEnabled: boolean;
  privacyNoticeVersion: string;
  envPublicIngressForcedOn: boolean;
  envPublicIngressForcedOff: boolean;
};

async function patchSettings(body: unknown) {
  const response = await fetch("/api/bomi/recruitment/settings", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-bomi-request": "1",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? "Careers settings could not be saved.");
  }
}

export function RecruitmentCareersControls({
  businessId,
  careersSiteUrl,
  initialSettings,
  publishedCount,
}: {
  businessId: string;
  careersSiteUrl?: string;
  initialSettings: SettingsState;
  publishedCount: number;
}) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(patch: Partial<SettingsState>) {
    setSaving(true);
    setError("");
    try {
      await patchSettings({
        businessId,
        publicIntakeEnabled: patch.publicIntakeEnabled ?? settings.publicIntakeEnabled,
        testIntakeEnabled: patch.testIntakeEnabled ?? settings.testIntakeEnabled,
        privacyNoticeVersion: patch.privacyNoticeVersion ?? settings.privacyNoticeVersion,
      });
      setSettings((current) => ({ ...current, ...patch }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Careers settings could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const applicationsOpen = settings.publicIntakeEnabled;
  const listingsOnly =
    publishedCount > 0 && !applicationsOpen && !settings.testIntakeEnabled;

  return (
    <section className="space-y-4 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-paper)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Careers website</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--bomi-text-muted)]">
            Published vacancies appear on the careers site immediately. Turn on application intake when
            you are ready to receive applications on the website.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-full border border-[var(--bomi-border)] bg-white px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--bomi-ink)]">
            {publishedCount} published
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${
              applicationsOpen
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-amber-200 bg-amber-50 text-amber-950"
            }`}
          >
            {applicationsOpen ? "Applications open" : "Listings only"}
          </span>
        </div>
      </div>

      {listingsOnly ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {publishedCount} published {publishedCount === 1 ? "vacancy is" : "vacancies are"} live, but the
          careers site cannot accept applications until you enable intake below.
        </p>
      ) : null}

      {settings.envPublicIngressForcedOn ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          Platform configuration forces public application intake on for this environment.
        </p>
      ) : null}
      {settings.envPublicIngressForcedOff ? (
        <p className="rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm text-[var(--bomi-text-muted)]">
          Platform configuration blocks public application intake. Contact your administrator to change
          this.
        </p>
      ) : null}

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={settings.publicIntakeEnabled}
          disabled={saving || settings.envPublicIngressForcedOff || settings.envPublicIngressForcedOn}
          onChange={async (event) => {
            const enabled = event.target.checked;
            await save({
              publicIntakeEnabled: enabled,
              testIntakeEnabled: enabled ? false : settings.testIntakeEnabled,
            });
          }}
        />
        <span>
          <span className="font-semibold">Accept applications on the careers website</span>
          <span className="mt-0.5 block text-[var(--bomi-text-muted)]">
            Candidates can submit applications for published vacancies. Set the notice version to match
            the careers site applicant notice.
          </span>
        </span>
      </label>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={settings.testIntakeEnabled}
          disabled={saving || settings.publicIntakeEnabled}
          onChange={async (event) => {
            await save({ testIntakeEnabled: event.target.checked });
          }}
        />
        <span>
          <span className="font-semibold">Owner test intake only</span>
          <span className="mt-0.5 block text-[var(--bomi-text-muted)]">
            Controlled test path for owners. Does not replace public intake for real candidates.
          </span>
        </span>
      </label>

      <label className="block text-sm">
        <span className="font-semibold">Applicant privacy notice version</span>
        <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
          Must match the version published on the careers site (for example <code>1.0</code>).
        </span>
        <input
          className="mt-1 w-full max-w-xs rounded-md border border-[var(--bomi-border)] bg-white px-3 py-2 text-sm"
          value={settings.privacyNoticeVersion}
          disabled={saving}
          onChange={(event) =>
            setSettings((current) => ({ ...current, privacyNoticeVersion: event.target.value }))
          }
          onBlur={async () => {
            const next = settings.privacyNoticeVersion.trim();
            if (!next || next === initialSettings.privacyNoticeVersion) return;
            await save({ privacyNoticeVersion: next });
          }}
        />
      </label>

      {careersSiteUrl ? (
        <p className="text-sm">
          <a
            href={careersSiteUrl}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[var(--bomi-copper)]"
          >
            Open careers website →
          </a>
        </p>
      ) : null}

      {error ? <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
    </section>
  );
}