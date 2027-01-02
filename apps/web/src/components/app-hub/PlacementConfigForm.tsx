"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const SAFE_PATH = /^\/[A-Za-z0-9\-._~/]*$/;
const PLACEMENT_KEY = /^[a-z0-9][a-z0-9._-]{0,60}$/;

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

function isValidPath(value: string): boolean {
  return SAFE_PATH.test(value) && !value.includes("..") && !value.includes("//");
}

export function PlacementConfigForm({
  placementId,
  placementType,
  initialPublicConfig,
  initialInternalConfig,
  disabled = false,
}: {
  placementId: string;
  placementType: string;
  initialPublicConfig: Record<string, unknown> | null;
  initialInternalConfig: Record<string, unknown> | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const initial = initialPublicConfig ?? {};
  const internal = initialInternalConfig ?? {};
  const hasSavedConfig = Object.keys(initial).length > 0;
  const values = useMemo(
    () => ({
      path: typeof initial.path === "string" ? initial.path : "/events",
      title:
        typeof initial.title === "string"
          ? initial.title
          : typeof initial.heading === "string"
            ? initial.heading
            : "",
      description: typeof initial.description === "string" ? initial.description : "",
      sectionKey: typeof initial.sectionKey === "string" ? initial.sectionKey : "",
      componentKey: typeof initial.componentKey === "string" ? initial.componentKey : "",
      label: typeof initial.label === "string" ? initial.label : "",
      href: typeof initial.href === "string" ? initial.href : "",
      position: typeof initial.position === "number" ? initial.position : 100,
      actionKey: typeof initial.actionKey === "string" ? initial.actionKey : "",
      cacheSeconds: typeof internal.cacheSeconds === "number" ? internal.cacheSeconds : 0,
      internalNote: typeof internal.internalNote === "string" ? internal.internalNote : "",
    }),
    [initial, internal],
  );
  const [editing, setEditing] = useState(!hasSavedConfig);
  const [path, setPath] = useState(values.path);
  const [title, setTitle] = useState(values.title);
  const [description, setDescription] = useState(values.description);
  const [sectionKey, setSectionKey] = useState(values.sectionKey);
  const [componentKey, setComponentKey] = useState(values.componentKey);
  const [label, setLabel] = useState(values.label);
  const [href, setHref] = useState(values.href);
  const [position, setPosition] = useState(values.position);
  const [actionKey, setActionKey] = useState(values.actionKey);
  const [cacheSeconds, setCacheSeconds] = useState(values.cacheSeconds);
  const [internalNote, setInternalNote] = useState(values.internalNote);
  const [changeReason, setChangeReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const built = useMemo(() => {
    const publicConfig: Record<string, unknown> = {};
    const issues: string[] = [];
    if (placementType === "dedicated_page") {
      if (!isValidPath(path.trim())) {
        issues.push("Page path must start with / and use only safe URL path characters (no spaces or ..).");
      }
      if (!title.trim()) issues.push("Page title is required.");
      if (title.trim().length > 120) issues.push("Page title must be 120 characters or fewer.");
      if (description.trim().length > 400) issues.push("Description must be 400 characters or fewer.");
      publicConfig.path = path.trim();
      publicConfig.title = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "navigation_item") {
      if (!label.trim()) issues.push("Navigation label is required.");
      if (label.trim().length > 60) issues.push("Navigation label must be 60 characters or fewer.");
      if (!isValidPath(href.trim())) {
        issues.push("Link path must start with / (for example /events).");
      }
      if (!Number.isInteger(position) || position < 0 || position > 1000) {
        issues.push("Position must be a whole number between 0 and 1000.");
      }
      publicConfig.label = label.trim();
      publicConfig.href = href.trim();
      publicConfig.position = Number(position);
    } else if (placementType === "page_section") {
      if (!PLACEMENT_KEY.test(sectionKey.trim())) {
        issues.push("Section key must use lowercase letters, numbers, dots, underscores or dashes.");
      }
      if (title.trim().length > 120) issues.push("Heading must be 120 characters or fewer.");
      if (description.trim().length > 400) issues.push("Description must be 400 characters or fewer.");
      publicConfig.sectionKey = sectionKey.trim();
      if (title.trim()) publicConfig.heading = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "embedded_component") {
      if (!PLACEMENT_KEY.test(componentKey.trim())) {
        issues.push("Component key must use lowercase letters, numbers, dots, underscores or dashes.");
      }
      if (title.trim().length > 120) issues.push("Heading must be 120 characters or fewer.");
      if (description.trim().length > 400) issues.push("Description must be 400 characters or fewer.");
      publicConfig.componentKey = componentKey.trim();
      if (title.trim()) publicConfig.heading = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "contextual_action") {
      if (!PLACEMENT_KEY.test(actionKey.trim())) {
        issues.push("Action key must use lowercase letters, numbers, dots, underscores or dashes.");
      }
      if (!label.trim()) issues.push("Action label is required.");
      if (label.trim().length > 80) issues.push("Action label must be 80 characters or fewer.");
      if (href.trim() && !isValidPath(href.trim())) {
        issues.push("Link path must be a safe path starting with /, or left blank.");
      }
      publicConfig.actionKey = actionKey.trim();
      publicConfig.label = label.trim();
      if (href.trim()) publicConfig.href = href.trim();
    }
    const internalConfig: Record<string, unknown> = {};
    if (!Number.isInteger(cacheSeconds) || cacheSeconds < 0 || cacheSeconds > 3600) {
      issues.push("Internal cache seconds must be a whole number between 0 and 3600.");
    }
    if (cacheSeconds > 0) internalConfig.cacheSeconds = Math.round(cacheSeconds);
    if (internalNote.trim().length > 500) {
      issues.push("Internal note must be 500 characters or fewer.");
    }
    if (internalNote.trim()) internalConfig.internalNote = internalNote.trim();
    if (changeReason.trim().length > 500) {
      issues.push("Change reason must be 500 characters or fewer.");
    }
    const issue = issues[0] ?? "";
    return {
      publicConfig,
      internalConfig,
      issue,
      config: issue ? null : { publicConfig, internalConfig },
    };
  }, [
    placementType,
    path,
    title,
    description,
    sectionKey,
    componentKey,
    label,
    href,
    position,
    actionKey,
    cacheSeconds,
    internalNote,
    changeReason,
  ]);
  const savedConfig = useMemo(
    () => ({ publicConfig: initial, internalConfig: internal }),
    [initial, internal],
  );
  const valid = Boolean(built.config);
  const dirty =
    Boolean(built.config) &&
    stableStringify(built.config) !== stableStringify(savedConfig);
  const canSubmit = editing && !disabled && !busy && valid && dirty;
  const disabledReason = !editing
    ? ""
    : disabled
      ? "Placement configuration is read-only in this state."
      : built.issue || (!dirty ? "Change a setting to enable saving." : "");

  function resetForm() {
    setPath(values.path);
    setTitle(values.title);
    setDescription(values.description);
    setSectionKey(values.sectionKey);
    setComponentKey(values.componentKey);
    setLabel(values.label);
    setHref(values.href);
    setPosition(values.position);
    setActionKey(values.actionKey);
    setCacheSeconds(values.cacheSeconds);
    setInternalNote(values.internalNote);
    setChangeReason("");
    setError("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || !built.config) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/apps/placements/${placementId}/config`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig: built.publicConfig,
          internalConfig: built.internalConfig,
          ...(changeReason.trim() ? { changeReason: changeReason.trim() } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The placement configuration could not be saved.");
        return;
      }
      toast.success("Placement configuration saved as a new version.");
      setChangeReason("");
      setEditing(false);
      router.refresh();
    } catch {
      setError("The placement configuration could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    const rows: Array<{ label: string; value: string }> = [];
    if (placementType === "dedicated_page") {
      rows.push({ label: "Page path", value: String(initial.path ?? "") });
      rows.push({ label: "Page title", value: String(initial.title ?? "") });
      if (typeof initial.description === "string" && initial.description) {
        rows.push({ label: "Public description", value: initial.description });
      }
    } else if (placementType === "navigation_item") {
      rows.push({ label: "Navigation label", value: String(initial.label ?? "") });
      rows.push({ label: "Link path", value: String(initial.href ?? "") });
      rows.push({ label: "Position", value: String(initial.position ?? "") });
    } else if (placementType === "page_section" || placementType === "embedded_component") {
      rows.push({
        label: placementType === "page_section" ? "Section key" : "Component key",
        value: String(
          placementType === "page_section"
            ? initial.sectionKey ?? ""
            : initial.componentKey ?? "",
        ),
      });
      if (typeof initial.heading === "string" && initial.heading) {
        rows.push({ label: "Heading", value: initial.heading });
      }
      if (typeof initial.description === "string" && initial.description) {
        rows.push({ label: "Description", value: initial.description });
      }
    } else if (placementType === "contextual_action") {
      rows.push({ label: "Action key", value: String(initial.actionKey ?? "") });
      rows.push({ label: "Action label", value: String(initial.label ?? "") });
      if (typeof initial.href === "string" && initial.href) {
        rows.push({ label: "Link path", value: initial.href });
      }
    }
    return (
      <div className="grid gap-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-xs text-[var(--bs-muted)]">{row.label}</dt>
              <dd className="mt-0.5 break-words font-semibold">{row.value}</dd>
            </div>
          ))}
        </dl>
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
            Saving changes creates a new placement configuration version. Republish if the placement
            is already live.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {placementType === "dedicated_page" ? (
        <>
          <div>
            <label htmlFor="placement-path" className="bs-label">
              Page path <span aria-hidden>*</span>
            </label>
            <input
              id="placement-path"
              className="bs-input font-mono text-sm"
              placeholder="/events"
              value={path}
              disabled={disabled || busy}
              onChange={(event) => setPath(event.target.value)}
            />
            <p className="mt-1 text-xs text-[var(--bs-muted)]">
              Relative path on the website, for example /events or /celebrations.
            </p>
          </div>
          <div>
            <label htmlFor="placement-title" className="bs-label">
              Page title <span aria-hidden>*</span>
            </label>
            <input
              id="placement-title"
              className="bs-input"
              maxLength={120}
              value={title}
              disabled={disabled || busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="placement-description" className="bs-label">
              Public description (optional)
            </label>
            <textarea
              id="placement-description"
              className="bs-input min-h-20"
              maxLength={400}
              value={description}
              disabled={disabled || busy}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </>
      ) : null}
      {placementType === "navigation_item" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="placement-nav-label" className="bs-label">
                Navigation label <span aria-hidden>*</span>
              </label>
              <input
                id="placement-nav-label"
                className="bs-input"
                maxLength={60}
                value={label}
                disabled={disabled || busy}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="placement-nav-href" className="bs-label">
                Link path <span aria-hidden>*</span>
              </label>
              <input
                id="placement-nav-href"
                className="bs-input font-mono text-sm"
                placeholder="/events"
                value={href}
                disabled={disabled || busy}
                onChange={(event) => setHref(event.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="placement-nav-position" className="bs-label">
              Position
            </label>
            <input
              id="placement-nav-position"
              type="number"
              min={0}
              max={1000}
              className="bs-input"
              value={position}
              disabled={disabled || busy}
              onChange={(event) => setPosition(Number(event.target.value))}
            />
          </div>
        </>
      ) : null}
      {placementType === "page_section" || placementType === "embedded_component" ? (
        <>
          <div>
            <label htmlFor="placement-key" className="bs-label">
              {placementType === "page_section" ? "Section key" : "Component key"}{" "}
              <span aria-hidden>*</span>
            </label>
            <input
              id="placement-key"
              className="bs-input font-mono text-sm"
              placeholder={placementType === "page_section" ? "moments" : "moments-gallery"}
              value={placementType === "page_section" ? sectionKey : componentKey}
              disabled={disabled || busy}
              onChange={(event) =>
                placementType === "page_section"
                  ? setSectionKey(event.target.value)
                  : setComponentKey(event.target.value)
              }
            />
          </div>
          <div>
            <label htmlFor="placement-heading" className="bs-label">
              Heading (optional)
            </label>
            <input
              id="placement-heading"
              className="bs-input"
              maxLength={120}
              value={title}
              disabled={disabled || busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="placement-description" className="bs-label">
              Description (optional)
            </label>
            <textarea
              id="placement-description"
              className="bs-input min-h-20"
              maxLength={400}
              value={description}
              disabled={disabled || busy}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </>
      ) : null}
      {placementType === "contextual_action" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="placement-action-key" className="bs-label">
                Action key <span aria-hidden>*</span>
              </label>
              <input
                id="placement-action-key"
                className="bs-input font-mono text-sm"
                placeholder="view-events"
                value={actionKey}
                disabled={disabled || busy}
                onChange={(event) => setActionKey(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="placement-action-label" className="bs-label">
                Action label <span aria-hidden>*</span>
              </label>
              <input
                id="placement-action-label"
                className="bs-input"
                maxLength={80}
                value={label}
                disabled={disabled || busy}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="placement-action-href" className="bs-label">
              Link path (optional)
            </label>
            <input
              id="placement-action-href"
              className="bs-input font-mono text-sm"
              placeholder="/events"
              value={href}
              disabled={disabled || busy}
              onChange={(event) => setHref(event.target.value)}
            />
          </div>
        </>
      ) : null}
      <div className="grid gap-4 border-t border-[var(--bs-line)] pt-4 sm:grid-cols-2">
        <div>
          <label htmlFor="placement-cache-seconds" className="bs-label">
            Internal cache seconds (operator-only)
          </label>
          <input
            id="placement-cache-seconds"
            type="number"
            min={0}
            max={3600}
            className="bs-input"
            value={cacheSeconds}
            disabled={disabled || busy}
            onChange={(event) => setCacheSeconds(Number(event.target.value))}
          />
        </div>
        <div>
          <label htmlFor="placement-internal-note" className="bs-label">
            Internal note (never exposed publicly)
          </label>
          <input
            id="placement-internal-note"
            className="bs-input"
            maxLength={500}
            value={internalNote}
            disabled={disabled || busy}
            onChange={(event) => setInternalNote(event.target.value)}
          />
        </div>
      </div>
      <div>
        <label htmlFor="placement-change-reason" className="bs-label">
          Change reason (optional)
        </label>
        <input
          id="placement-change-reason"
          className="bs-input"
          maxLength={500}
          value={changeReason}
          disabled={disabled || busy}
          onChange={(event) => setChangeReason(event.target.value)}
        />
      </div>
      {built.issue && dirty ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {built.issue}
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
          {busy ? "Saving…" : dirty ? "Save placement configuration" : "Saved"}
        </button>
        {hasSavedConfig ? (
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
        ) : null}
      </div>
    </form>
  );
}
