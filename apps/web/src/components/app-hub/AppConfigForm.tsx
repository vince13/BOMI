"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const MOMENTS_SCHEMA_REF = "bomi.moments.config.v1";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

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
  const [visibility, setVisibility] = useState(defaults.defaultGalleryVisibility);
  const [uploadMaxMB, setUploadMaxMB] = useState(defaults.uploadMaxMB);
  const [allowedTypes, setAllowedTypes] = useState<string[]>(defaults.allowedImageTypes);
  const [guestUploads, setGuestUploads] = useState(defaults.guestUploadsEnabledByDefault);
  const [retentionDays, setRetentionDays] = useState(defaults.retentionDays);
  const [brandDisplayName, setBrandDisplayName] = useState(defaults.brandDisplayName);
  const [jsonConfig, setJsonConfig] = useState(
    JSON.stringify(initialConfig ?? {}, null, 2),
  );
  const [changeReason, setChangeReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleType(type: string) {
    setAllowedTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    setError("");
    let config: Record<string, unknown>;
    if (isMoments) {
      if (allowedTypes.length === 0) {
        setError("Choose at least one allowed image type.");
        return;
      }
      if (!Number.isFinite(uploadMaxMB) || uploadMaxMB < 1 || uploadMaxMB > 25) {
        setError("Upload limit must be between 1 MB and 25 MB.");
        return;
      }
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
        setError("Retention days must be a whole number between 1 and 3650.");
        return;
      }
      config = {
        defaultGalleryVisibility: visibility,
        uploadMaxBytes: Math.round(uploadMaxMB * 1024 * 1024),
        allowedImageTypes: allowedTypes,
        guestUploadsEnabledByDefault: guestUploads,
        retentionDays,
        ...(brandDisplayName.trim() ? { brandDisplayName: brandDisplayName.trim() } : {}),
      };
    } else {
      try {
        const parsed = JSON.parse(jsonConfig) as unknown;
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          setError("Configuration must be a JSON object.");
          return;
        }
        config = parsed as Record<string, unknown>;
      } catch {
        setError("Configuration must be valid JSON.");
        return;
      }
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/apps/installations/${installationId}/config`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          config,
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
      router.refresh();
    } catch {
      setError("The configuration could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {isMoments ? (
        <>
          <div>
            <label htmlFor="apps-default-visibility" className="bs-label">
              Default gallery visibility
            </label>
            <select
              id="apps-default-visibility"
              className="bs-select"
              value={visibility}
              disabled={disabled || busy}
              onChange={(event) => setVisibility(event.target.value)}
            >
              <option value="restricted">Restricted — shared link required</option>
              <option value="public">Public — listed on approved channel pages</option>
              <option value="private">Private — organiser only</option>
            </select>
          </div>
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
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary" disabled={disabled || busy}>
          {busy ? "Saving…" : "Save configuration"}
        </button>
      </div>
    </form>
  );
}
