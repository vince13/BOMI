"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { WorkspaceMedia } from "../../../lib/storefront-workspace.server";

export function MediaPanel({
  businessId,
  media,
  associations = [],
}: {
  businessId: string;
  media: readonly WorkspaceMedia[];
  associations?: ReadonlyArray<{ mediaId: string; productName: string }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [externalUrl, setExternalUrl] = useState("");
  const [altText, setAltText] = useState("");
  const [rightsNote, setRightsNote] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [view, setView] = useState<"library" | "archive">("library");

  const activeMedia = useMemo(
    () => media.filter((item) => item.status !== "withdrawn" && item.status !== "rejected"),
    [media],
  );
  const archivedMedia = useMemo(
    () => media.filter((item) => item.status === "withdrawn" || item.status === "rejected"),
    [media],
  );
  const visibleMedia = view === "archive" ? archivedMedia : activeMedia;

  async function addExternal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^https:\/\//i.test(externalUrl.trim())) {
      setError("Enter a public HTTPS image URL.");
      return;
    }
    setFormBusy(true);
    try {
      const response = await fetch("/api/bomi/commerce/media", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          bucket: "external",
          objectKey: `external/${Date.now()}`,
          publicPath: externalUrl.trim(),
          contentType: "image/jpeg",
          altText: altText.trim() || null,
          rightsNote: rightsNote.trim() || null,
          visibility: "public",
        }),
      });
      const body = (await response.json()) as { message?: string; status?: string };
      if (!response.ok) throw new Error(body.message ?? "The image could not be saved.");
      toast.success("Image added as pending. Approve it before customers can see it.");
      setExternalUrl("");
      setAltText("");
      setRightsNote("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The image could not be saved.",
      );
    } finally {
      setFormBusy(false);
    }
  }

  async function uploadFile() {
    if (!file) return;
    setError("");
    setUploadMessage("");
    setFormBusy(true);
    try {
      const form = new FormData();
      form.set("businessId", businessId);
      form.set("file", file);
      form.set("altText", altText.trim() || file.name);
      form.set("rightsNote", rightsNote.trim());
      const uploadResponse = await fetch("/api/bomi-media-upload", {
        method: "POST",
        headers: { "x-bomi-request": "1" },
        body: form,
      });
      const metadata = (await uploadResponse.json()) as { id?: string; message?: string };
      if (!uploadResponse.ok || !metadata.id) {
        throw new Error(
          metadata.message ??
            "Product-media storage is not configured. Add an external HTTPS image URL instead.",
        );
      }
      setFile(null);
      setUploadMessage(
        "Image uploaded to private quarantine and saved as pending. Preview and approve it below.",
      );
      toast.success("Image uploaded to quarantine; approval is still pending.");
      router.refresh();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "The upload could not complete.",
      );
    } finally {
      setFormBusy(false);
    }
  }

  async function preview(id: string) {
    setActionBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/media/${id}/preview`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      const body = (await response.json()) as { url?: string; message?: string };
      if (!response.ok || !body.url) throw new Error(body.message ?? "Preview is not available.");
      setPreviewUrls((current) => ({ ...current, [id]: body.url! }));
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "Preview is not available.");
    } finally {
      setActionBusyId(null);
    }
  }

  async function approve(id: string) {
    setActionBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/media/${id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The image could not be approved.");
      toast.success("Image approved and published.");
      setPreviewUrls((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      router.refresh();
    } catch (approveError) {
      setError(
        approveError instanceof Error ? approveError.message : "The image could not be approved.",
      );
    } finally {
      setActionBusyId(null);
    }
  }

  async function reject(id: string) {
    setActionBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/media/${id}/reject`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The image could not be rejected.");
      toast.success("Image rejected and removed from quarantine.");
      router.refresh();
    } catch (rejectError) {
      setError(
        rejectError instanceof Error ? rejectError.message : "The image could not be rejected.",
      );
    } finally {
      setActionBusyId(null);
    }
  }

  async function withdraw(id: string) {
    setActionBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/media/${id}/withdraw`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The image could not be withdrawn.");
      toast.success("Image withdrawn from public delivery.");
      router.refresh();
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : "The image could not be withdrawn.",
      );
    } finally {
      setActionBusyId(null);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Media library</p>
      <h2 className="bs-display mt-1 text-2xl">Photography that sells the plate.</h2>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
          {view === "archive"
            ? "Archived images are withdrawn or rejected and are not shown in the active library. They stay on record for audit only."
            : "New images start as pending. Approve them before customers see them on the storefront. Withdrawn images move to the archive."}
        </p>
        {archivedMedia.length > 0 ? (
          <button
            type="button"
            className="bs-btn bs-btn-light shrink-0 text-xs"
            onClick={() => setView((current) => (current === "archive" ? "library" : "archive"))}
          >
            {view === "archive"
              ? "Back to media library"
              : `View archive (${archivedMedia.length})`}
          </button>
        ) : null}
      </div>

      {view === "library" ? (
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={addExternal}
          className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4"
        >
          <h3 className="text-sm font-semibold">Add an image by URL</h3>
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            The image is saved as pending until it is approved in the library.
          </p>
          <div className="mt-3 grid gap-3">
            <div>
              <label htmlFor="media-url" className="bs-label">
                Public image URL
              </label>
              <input
                id="media-url"
                className="bs-input"
                value={externalUrl}
                onChange={(event) => setExternalUrl(event.target.value)}
                placeholder="https://images.example.com/dish.jpg"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="media-alt" className="bs-label">
                  Alt text
                </label>
                <input
                  id="media-alt"
                  className="bs-input"
                  value={altText}
                  onChange={(event) => setAltText(event.target.value)}
                  placeholder="Approved image description"
                />
              </div>
              <div>
                <label htmlFor="media-rights" className="bs-label">
                  Rights note
                </label>
                <input
                  id="media-rights"
                  className="bs-input"
                  value={rightsNote}
                  onChange={(event) => setRightsNote(event.target.value)}
                  placeholder="Owned / licensed"
                />
              </div>
            </div>
            <button
              type="submit"
              className="bs-btn bs-btn-primary justify-self-start"
              disabled={formBusy}
            >
              Add image
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <h3 className="text-sm font-semibold">Upload to private quarantine</h3>
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            Supported after the separate public media bucket and R2 credentials are configured.
            Uploaded files stay private in quarantine until approval copies them to public media
            storage.
          </p>
          <div className="mt-3 grid gap-3">
            <label className="bs-btn bs-btn-light cursor-pointer justify-self-start text-xs">
              {file ? file.name : "Choose an image"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              className="bs-btn bs-btn-light justify-self-start"
              disabled={formBusy || !file}
              onClick={() => void uploadFile()}
            >
              {formBusy ? "Uploading…" : "Upload to quarantine"}
            </button>
            <div>
              <label htmlFor="upload-alt" className="bs-label">
                Alt text
              </label>
              <input
                id="upload-alt"
                className="bs-input"
                value={altText}
                onChange={(event) => setAltText(event.target.value)}
                placeholder="Approved image description"
              />
            </div>
            <div>
              <label htmlFor="upload-rights" className="bs-label">
                Rights note
              </label>
              <input
                id="upload-rights"
                className="bs-input"
                value={rightsNote}
                onChange={(event) => setRightsNote(event.target.value)}
                placeholder="Owned / licensed"
              />
            </div>
            {uploadMessage ? <p className="text-xs text-[#1f6b4a]">{uploadMessage}</p> : null}
          </div>
        </div>
      </div>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleMedia.length === 0 ? (
          <p className="col-span-full rounded-xl border border-dashed border-[#d8cfc2] p-6 text-center text-sm text-[var(--bs-muted)]">
            {view === "archive"
              ? "No archived images."
              : "No active media yet. Add a product photo to bring the storefront to life."}
          </p>
        ) : null}
        {visibleMedia.map((item) => {
          const previewUrl = previewUrls[item.id];
          const isExternal = /^https?:\/\//i.test(item.publicPath);
          const canInlinePreview = isExternal;
          const imageSrc = previewUrl ?? (canInlinePreview ? item.publicPath : "");
          const rowBusy = actionBusyId === item.id;
          const readOnly = view === "archive";
          return (
            <article
              key={item.id}
              className="min-w-0 overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-white"
            >
              <div className="aspect-[4/3] overflow-hidden bg-[#f4efe7]">
                {imageSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageSrc}
                    alt={item.altText ?? "Product media"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full place-items-center p-4 text-center text-xs text-[var(--bs-muted)]">
                    {item.status === "withdrawn"
                      ? "Withdrawn from the storefront — quarantine previews are not available"
                      : item.status === "approved"
                        ? item.publicPath
                        : "Private quarantine — preview required"}
                  </div>
                )}
              </div>
              <div className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{item.altText || "Untitled image"}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.62rem] font-semibold ${
                      item.status === "approved"
                        ? "bg-[#edf7f1] text-[#1f6b4a]"
                        : item.status === "withdrawn"
                          ? "bg-[#f3f0ec] text-[#5c5348]"
                          : "bg-[#fff7ea] text-[#8a5a12]"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-1 break-all text-[0.68rem] text-[var(--bs-muted)]">
                  {item.publicPath}
                  {item.status === "approved"
                    ? ""
                    : item.status === "withdrawn"
                      ? " · Not shown to customers"
                      : " · Pending approval"}
                </p>
                <p className="mt-1 text-[0.68rem] text-[var(--bs-muted)]">
                  {associations.find((entry) => entry.mediaId === item.id)?.productName
                    ? `Linked to ${associations.find((entry) => entry.mediaId === item.id)?.productName}`
                    : "Not linked to a product"}
                </p>
                {readOnly ? (
                  <p className="mt-2 text-[0.68rem] text-[var(--bs-muted)]">Archived — read-only</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                      disabled={rowBusy}
                      onClick={() => void preview(item.id)}
                    >
                      {rowBusy ? "Opening…" : "Preview"}
                    </button>
                    {item.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          className="bs-btn bs-btn-primary px-3 py-1.5 text-xs"
                          disabled={rowBusy}
                          onClick={() => void approve(item.id)}
                        >
                          {rowBusy ? "Approving…" : "Approve"}
                        </button>
                        <button
                          type="button"
                          className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                          disabled={rowBusy}
                          onClick={() => void reject(item.id)}
                        >
                          {rowBusy ? "Rejecting…" : "Reject"}
                        </button>
                      </>
                    ) : null}
                    {item.status === "approved" ? (
                      <button
                        type="button"
                        className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                        disabled={rowBusy}
                        onClick={() => void withdraw(item.id)}
                      >
                        {rowBusy ? "Archiving…" : "Withdraw to archive"}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
