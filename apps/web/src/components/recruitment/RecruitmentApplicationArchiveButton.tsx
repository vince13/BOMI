"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RecruitmentApplicationArchiveButton({
  applicationId,
  archived,
  compact = false,
}: {
  applicationId: string;
  archived: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setSaving(true);
    setError("");
    try {
      const path = archived
        ? `/api/bomi/recruitment/applications/${applicationId}/unarchive`
        : `/api/bomi/recruitment/applications/${applicationId}/archive`;
      const response = await fetch(path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "x-bomi-request": "1",
        },
        body: JSON.stringify({}),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "The application could not be updated.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The application could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={compact ? "inline-flex flex-col items-start gap-1" : "space-y-2"}>
      <button
        type="button"
        disabled={saving}
        onClick={toggle}
        className={
          compact
            ? "text-sm font-semibold text-[var(--bomi-copper)] disabled:opacity-60"
            : "rounded-md border border-[var(--bomi-border)] px-4 py-2 text-sm font-semibold"
        }
      >
        {saving
          ? "…"
          : archived
            ? compact
              ? "Restore"
              : "Restore to active register"
            : compact
              ? "Archive"
              : "Archive application"}
      </button>
      {error ? <p className="text-xs text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
    </div>
  );
}