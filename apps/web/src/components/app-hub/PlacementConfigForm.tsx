"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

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
  const values = useMemo(
    () => ({
      path: typeof initial.path === "string" ? initial.path : "/events",
      title: typeof initial.title === "string" ? initial.title : "",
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

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    setError("");
    const publicConfig: Record<string, unknown> = {};
    if (placementType === "dedicated_page") {
      publicConfig.path = path.trim();
      publicConfig.title = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "navigation_item") {
      publicConfig.label = label.trim();
      publicConfig.href = href.trim();
      publicConfig.position = Number(position);
    } else if (placementType === "page_section") {
      publicConfig.sectionKey = sectionKey.trim();
      if (title.trim()) publicConfig.heading = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "embedded_component") {
      publicConfig.componentKey = componentKey.trim();
      if (title.trim()) publicConfig.heading = title.trim();
      if (description.trim()) publicConfig.description = description.trim();
    } else if (placementType === "contextual_action") {
      publicConfig.actionKey = actionKey.trim();
      publicConfig.label = label.trim();
      if (href.trim()) publicConfig.href = href.trim();
    }
    const internalConfig: Record<string, unknown> = {};
    if (Number.isFinite(cacheSeconds) && cacheSeconds > 0) {
      internalConfig.cacheSeconds = Math.round(Number(cacheSeconds));
    }
    if (internalNote.trim()) internalConfig.internalNote = internalNote.trim();
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/apps/placements/${placementId}/config`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          publicConfig,
          internalConfig,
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
      router.refresh();
    } catch {
      setError("The placement configuration could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {placementType === "dedicated_page" ? (
        <>
          <div>
            <label htmlFor="placement-path" className="bs-label">
              Page path
            </label>
            <input
              id="placement-path"
              className="bs-input"
              value={path}
              disabled={disabled || busy}
              onChange={(event) => setPath(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="placement-title" className="bs-label">
              Page title
            </label>
            <input
              id="placement-title"
              className="bs-input"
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
                Navigation label
              </label>
              <input
                id="placement-nav-label"
                className="bs-input"
                value={label}
                disabled={disabled || busy}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="placement-nav-href" className="bs-label">
                Link path
              </label>
              <input
                id="placement-nav-href"
                className="bs-input"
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
              {placementType === "page_section" ? "Section key" : "Component key"}
            </label>
            <input
              id="placement-key"
              className="bs-input"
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
                Action key
              </label>
              <input
                id="placement-action-key"
                className="bs-input"
                value={actionKey}
                disabled={disabled || busy}
                onChange={(event) => setActionKey(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="placement-action-label" className="bs-label">
                Action label
              </label>
              <input
                id="placement-action-label"
                className="bs-input"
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
              className="bs-input"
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
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary" disabled={disabled || busy}>
          {busy ? "Saving…" : "Save placement configuration"}
        </button>
      </div>
    </form>
  );
}
