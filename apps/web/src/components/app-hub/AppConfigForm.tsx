"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";
import { configSummaryEntries } from "../../lib/app-hub-display";

const MOMENTS_SCHEMA_REF = "bomi.moments.config.v1";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const VISIBILITY_OPTIONS = [
  {
    value: "restricted",
    title: "Restricted — private link only",
    badge: "Recommended",
    description:
      "Not listed publicly. Only people you send a private share link to can view or download approved photos.",
  },
  {
    value: "public",
    title: "Public — visible on your website",
    badge: "Most open",
    description:
      "Approved photos can appear on approved website pages (for example D Sams) and anyone with the public gallery link can view them.",
  },
  {
    value: "private",
    title: "Private — organisers only",
    badge: "Most private",
    description:
      "Hidden from public galleries and share links. Only authorised organisers can review and download photos.",
  },
] as const;

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function visibilityLabel(value: string): string {
  return VISIBILITY_OPTIONS.find((option) => option.value === value)?.title ?? value;
}

function visibilityDescription(value: string): string {
  return VISIBILITY_OPTIONS.find((option) => option.value === value)?.description ?? "";
}

export function AppConfigForm({
  installationId,
  schemaRef,
  initialConfig,
  disabled = false,
}: {
  installationId: string;
  schemaRef: string;
  initialConfig: Record<string, unknown> | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const isMoments = schemaRef === MOMENTS_SCHEMA_REF;
  const hasExistingConfig =
    initialConfig !== null &&
    typeof initialConfig === "object" &&
    Object.keys(initialConfig).length > 0;
  const defaults = useMemo(
    () => ({
      defaultGalleryVisibility:
        typeof initialConfig?.defaultGalleryVisibility === "string"
          ? initialConfig.defaultGalleryVisibility
          : "restricted",
      uploadMaxMB:
        typeof initialConfig?.uploadMaxBytes === "number"
          ? Math.max(1, Math.round((initialConfig.uploadMaxBytes / (1024 * 1024)) * 10) / 10)
          : 10,
      allowedImageTypes: Array.isArray(initialConfig?.allowedImageTypes)
        ? (initialConfig.allowedImageTypes as string[]).filter((value): value is string =>
            (IMAGE_TYPES as readonly string[]).includes(value),
          )
        : [...IMAGE_TYPES],
      guestUploadsEnabledByDefault:
        typeof initialConfig?.guestUploadsEnabledByDefault === "boolean"
          ? initialConfig.guestUploadsEnabledByDefault
          : true,
      retentionDays:
        typeof initialConfig?.retentionDays === "number" ? initialConfig.retentionDays : 90,
      brandDisplayName:
        typeof initialConfig?.brandDisplayName === "string" ? initialConfig.brandDisplayName : "",
    }),
    [initialConfig],
  );
  const [editing, setEditing] = useState(!hasExistingConfig);
  const [visibility, setVisibility] = useState(defaults.defaultGalleryVisibility);
  const [uploadMaxMB, setUploadMaxMB] = useState(defaults.uploadMaxMB);
  const [allowedTypes, setAllowedTypes] = useState<string[]>(defaults.allowedImageTypes);
  const [guestUploads, setGuestUploads] = useState(defaults.guestUploadsEnabledByDefault);
  const [retentionDays, setRetentionDays] = useState(defaults.retentionDays);
  const [brandDisplayName, setBrandDisplayName] = useState(defaults.brandDisplayName);
  const [jsonConfig, setJsonConfig] = useState(JSON.stringify(initialConfig ?? {}, null, 2));
  const [changeReason, setChangeReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleType(type: string) {
    setAllowedTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  }

  const built = useMemo(() => {
    if (isMoments) {
      if (allowedTypes.length === 0) {
        return { config: null as Record<string, unknown> | null, error: "Choose at least one allowed image type." };
      }
      if (!Number.isFinite(uploadMaxMB) || uploadMaxMB < 1 || uploadMaxMB > 25) {
        return { config: null as Record<string, unknown> | null, error: "Upload limit must be between 1 MB and 25 MB." };
      }
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
        return {
          config: null as Record<string, unknown> | null,
          error: "Retention days must be a whole number between 1 and 3650.",
        };
      }
      return {
        config: {
          defaultGalleryVisibility: visibility,
          uploadMaxBytes: Math.round(uploadMaxMB * 1024 * 1024),
          allowedImageTypes: allowedTypes,
          guestUploadsEnabledByDefault: guestUploads,
          retentionDays,
          ...(brandDisplayName.trim() ? { brandDisplayName: brandDisplayName.trim() } : {}),
        } as Record<string, unknown>,
        error: "",
      };
    }
    try {
      const parsed = JSON.parse(jsonConfig) as unknown;
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return { config: null as Record<string, unknown> | null, error: "Configuration must be a JSON object." };
      }
      return { config: parsed as Record<string, unknown>, error: "" };
    } catch {
      return { config: null as Record<string, unknown> | null, error: "Configuration must be valid JSON." };
    }
  }, [
    isMoments,
    visibility,
    uploadMaxMB,
    allowedTypes,
    guestUploads,
    retentionDays,
    brandDisplayName,
    jsonConfig,
  ]);
  const savedSnapshot = useMemo(() => {
    if (isMoments) {
      return {
        defaultGalleryVisibility: defaults.defaultGalleryVisibility,
        uploadMaxBytes: Math.round(defaults.uploadMaxMB * 1024 * 1024),
        allowedImageTypes: defaults.allowedImageTypes,
        guestUploadsEnabledByDefault: defaults.guestUploadsEnabledByDefault,
        retentionDays: defaults.retentionDays,
        ...(defaults.brandDisplayName.trim()
          ? { brandDisplayName: defaults.brandDisplayName.trim() }
          : {}),
      };
    }
    return initialConfig ?? {};
  }, [isMoments, defaults, initialConfig]);
  const valid = Boolean(built.config) && !built.error && changeReason.trim().length <= 500;
  const dirty =
    Boolean(built.config) && stableStringify(built.config) !== stableStringify(savedSnapshot);
  const canSubmit = editing && !disabled && !busy && valid && dirty;
  const disabledReason = !editing
    ? ""
    : disabled
      ? "Configuration is read-only while the application is suspended, uninstalled or unavailable."
      : built.error || (changeReason.trim().length > 500 ? "Change reason must be 500 characters or fewer." : !dirty ? "Change a setting to enable saving." : "");

  function resetForm() {
    setVisibility(defaults.defaultGalleryVisibility);
    setUploadMaxMB(defaults.uploadMaxMB);
    setAllowedTypes([...defaults.allowedImageTypes]);
    setGuestUploads(defaults.guestUploadsEnabledByDefault);
    setRetentionDays(defaults.retentionDays);
    setBrandDisplayName(defaults.brandDisplayName);
    setJsonConfig(JSON.stringify(initialConfig ?? {}, null, 2));
    setChangeReason("");
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || !built.config) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/apps/installations/${installationId}/config`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          config: built.config,
          ...(changeReason.trim() ? { changeReason: changeReason.trim() } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The configuration could not be saved.");
        return;
      }
      toast.success("Configuration saved as a new version.");
      setChangeReason("");
      setEditing(false);
      router.refresh();
    } catch {
      setError("The configuration could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <div className="grid gap-4">
        {isMoments ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3">
              <dt className="text-xs text-[var(--bs-muted)]">Default gallery visibility</dt>
              <dd className="mt-1 font-semibold">
                {visibilityLabel(defaults.defaultGalleryVisibility)}
              </dd>
              <dd className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
                {visibilityDescription(defaults.defaultGalleryVisibility)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--bs-muted)]">Maximum upload size</dt>
              <dd className="mt-0.5 font-semibold">{defaults.uploadMaxMB} MB per photo</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--bs-muted)]">Media retention</dt>
              <dd className="mt-0.5 font-semibold">{defaults.retentionDays} days</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--bs-muted)]">Allowed image types</dt>
              <dd className="mt-0.5 font-semibold">
                {defaults.allowedImageTypes.map((type) => type.replace("image/", "").toUpperCase()).join(", ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--bs-muted)]">Guest uploads for new events</dt>
              <dd className="mt-0.5 font-semibold">
                {defaults.guestUploadsEnabledByDefault ? "Open by default" : "Closed by default"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--bs-muted)]">Brand display name</dt>
              <dd className="mt-0.5 font-semibold">{defaults.brandDisplayName || "Not set"}</dd>
            </div>
          </dl>
        ) : (
          <dl className="grid gap-3 rounded-xl border border-[var(--bs-line)] bg-white/70 p-4 text-sm sm:grid-cols-2">
            {configSummaryEntries(initialConfig).map((entry) => (
              <div key={entry.label}>
                <dt className="text-xs text-[var(--bs-muted)]">{entry.label}</dt>
                <dd className="mt-0.5 font-semibold">{entry.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="bs-btn bs-btn-light disabled:opacity-50"
            disabled={disabled || busy}
            onClick={() => {
              resetForm();
              setEditing(true);
            }}
          >
            Edit configuration
          </button>
          <p className="text-xs text-[var(--bs-muted)]">
            Editing creates a new immutable configuration version; existing versions stay in history.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {isMoments ? (
        <>
          <fieldset>
            <legend className="bs-label">Default gallery visibility</legend>
            <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
              Applied to new events. You can override each event&apos;s gallery access later in the
              event&apos;s Gallery publication settings.
            </p>
            <div className="mt-3 grid gap-2">
              {VISIBILITY_OPTIONS.map((option) => {
                const selected = visibility === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                      selected
                        ? "border-[var(--bs-accent)] bg-[#fff8f2]"
                        : "border-[var(--bs-line)] bg-white/70 hover:border-[var(--bs-accent)]/50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="apps-default-visibility"
                      value={option.value}
                      checked={selected}
                      disabled={disabled || busy}
                      onChange={() => setVisibility(option.value)}
                      className="mt-1"
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                        {option.title}
                        <span className="rounded-full border border-[var(--bs-line)] bg-white/70 px-2 py-0.5 text-[0.65rem] font-semibold text-[var(--bs-muted)]">
                          {option.badge}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-[var(--bs-muted)]">
                        {option.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="apps-upload-max" className="bs-label">
                Maximum upload size (MB)
              </label>
              <input
                id="apps-upload-max"
                type="number"
                min={1}
                max={25}
                step={0.5}
                className="bs-input"
                value={uploadMaxMB}
                disabled={disabled || busy}
                onChange={(event) => setUploadMaxMB(Number(event.target.value))}
              />
              <p className="mt-1 text-xs text-[var(--bs-muted)]">Between 1 and 25 MB per photo.</p>
            </div>
            <div>
              <label htmlFor="apps-retention-days" className="bs-label">
                Media retention (days)
              </label>
              <input
                id="apps-retention-days"
                type="number"
                min={1}
                max={3650}
                step={1}
                className="bs-input"
                value={retentionDays}
                disabled={disabled || busy}
                onChange={(event) => setRetentionDays(Number(event.target.value))}
              />
              <p className="mt-1 text-xs text-[var(--bs-muted)]">
                Whole days between 1 and 3650; the retention worker cleans up eligible media.
              </p>
            </div>
          </div>
          <fieldset>
            <legend className="bs-label">Allowed image types</legend>
            <div className="mt-1 flex flex-wrap gap-4">
              {IMAGE_TYPES.map((type) => (
                <label key={type} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={allowedTypes.includes(type)}
                    disabled={disabled || busy}
                    onChange={() => toggleType(type)}
                  />
                  {type.replace("image/", "").toUpperCase()}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={guestUploads}
              disabled={disabled || busy}
              onChange={(event) => setGuestUploads(event.target.checked)}
            />
            Allow guest uploads by default for new events
          </label>
          <div>
            <label htmlFor="apps-brand-name" className="bs-label">
              Brand display name (optional)
            </label>
            <input
              id="apps-brand-name"
              type="text"
              maxLength={120}
              className="bs-input"
              value={brandDisplayName}
              disabled={disabled || busy}
              onChange={(event) => setBrandDisplayName(event.target.value)}
            />
            <p className="mt-1 text-xs text-[var(--bs-muted)]">
              Shown to guests where the event or organiser name is displayed, if provided.
            </p>
          </div>
        </>
      ) : (
        <div>
          <label htmlFor="apps-json-config" className="bs-label">
            Configuration JSON
          </label>
          <textarea
            id="apps-json-config"
            className="bs-input min-h-40 font-mono text-xs"
            value={jsonConfig}
            disabled={disabled || busy}
            onChange={(event) => setJsonConfig(event.target.value)}
          />
        </div>
      )}
      <div>
        <label htmlFor="apps-change-reason" className="bs-label">
          Change reason (optional)
        </label>
        <input
          id="apps-change-reason"
          type="text"
          maxLength={500}
          className="bs-input"
          value={changeReason}
          disabled={disabled || busy}
          onChange={(event) => setChangeReason(event.target.value)}
        />
      </div>
      {built.error && dirty ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {built.error}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={!canSubmit}
        >
          {busy ? "Saving…" : dirty ? "Save configuration" : "Saved"}
        </button>
        {hasExistingConfig ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={busy}
            onClick={() => {
              resetForm();
              setEditing(false);
            }}
          >
            Cancel
          </button>
        ) : null}
        {disabledReason ? (
          <p className="text-xs text-[var(--bs-muted)]">{disabledReason}</p>
        ) : dirty ? (
          <p className="text-xs text-[var(--bs-muted)]">
            Saving creates a new configuration version; previous versions remain in history.
          </p>
        ) : null}
      </div>
    </form>
  );
}
