"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { WorkspaceMedia } from "../../../lib/storefront-workspace.server";

async function sha256Hex(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function MediaPanel({
  businessId,
  media,
}: {
  businessId: string;
  media: readonly WorkspaceMedia[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [externalUrl, setExternalUrl] = useState("");
  const [altText, setAltText] = useState("");
  const [rightsNote, setRightsNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);

  async function addExternal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^https:\/\//i.test(externalUrl.trim())) {
      setError("Enter a public HTTPS image URL.");
      return;
    }
    setBusy(true);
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
          status: "approved",
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The image could not be saved.");
      toast.success("Image added to the media library.");
      setExternalUrl("");
      setAltText("");
      setRightsNote("");
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The image could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile() {
    if (!file) return;
    setError("");
    setUploadMessage("");
    setBusy(true);
    try {
      const checksumSha256 = await sha256Hex(file);
      const intentResponse = await fetch("/api/bomi/commerce/media/upload-intent", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          fileName: file.name,
          contentType: file.type,
          byteSize: file.size,
          checksumSha256,
        }),
      });
      const intent = (await intentResponse.json()) as {
        message?: string;
        upload?: {
          url: string;
          headers: Record<string, string>;
          bucket: string;
          objectKey: string;
        };
        metadata?: {
          bucket: string;
          objectKey: string;
          publicPath: string;
          contentType: string;
          byteSize: number;
        };
      };
      if (!intentResponse.ok || !intent.upload || !intent.metadata) {
        throw new Error(
          intent.message ??
            "Public product-media storage is not configured. Add an external HTTPS image URL instead.",
        );
      }
      const putResponse = await fetch(intent.upload.url, {
        method: "PUT",
        headers: intent.upload.headers,
        body: file,
      });
      if (!putResponse.ok) throw new Error("The image upload did not complete.");
      const metadataResponse = await fetch("/api/bomi/commerce/media", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          businessId,
          bucket: intent.metadata.bucket,
          objectKey: intent.metadata.objectKey,
          publicPath: intent.metadata.publicPath,
          contentType: intent.metadata.contentType,
          byteSize: intent.metadata.byteSize,
          altText: altText.trim() || file.name,
          rightsNote: rightsNote.trim() || null,
          visibility: "public",
          status: "pending",
        }),
      });
      const metadata = (await metadataResponse.json()) as { id?: string; message?: string };
      if (!metadataResponse.ok || !metadata.id) {
        throw new Error(metadata.message ?? "The uploaded image metadata could not be saved.");
      }
      const approveResponse = await fetch(`/api/bomi/commerce/media/${metadata.id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      setFile(null);
      if (!approveResponse.ok) {
        setUploadMessage(
          "Image uploaded and saved as pending. Approve it from the media library below.",
        );
        toast.success("Image uploaded; approval is still pending.");
        router.refresh();
        return;
      }
      setUploadMessage("Image uploaded and approved.");
      toast.success("Image uploaded.");
      router.refresh();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : "The upload could not complete.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function approve(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/media/${id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: "{}",
      });
      if (!response.ok) throw new Error("The image could not be approved.");
      toast.success("Image approved.");
      router.refresh();
    } catch (approveError) {
      setError(
        approveError instanceof Error ? approveError.message : "The image could not be approved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Media library</p>
      <h2 className="bs-display mt-1 text-2xl">Photography that sells the plate.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        Use approved public product media. Private evidence storage is never used for storefront
        images. Uploads require the separate public media bucket; external HTTPS URLs work now.
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={addExternal}
          className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4"
        >
          <h3 className="text-sm font-semibold">Add an image by URL</h3>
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
                  placeholder="Smoked jollof rice"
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
              disabled={busy}
            >
              Add image
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-[var(--bs-line)] bg-[#fbf7f0] p-4">
          <h3 className="text-sm font-semibold">Upload to public media storage</h3>
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            Supported after `COMMERCE_PUBLIC_MEDIA_BUCKET` and R2 credentials are configured. Files
            stay separate from private evidence.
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
              disabled={busy || !file}
              onClick={() => void uploadFile()}
            >
              {busy ? "Uploading…" : "Upload & approve"}
            </button>
            {uploadMessage ? <p className="text-xs text-[#1f6b4a]">{uploadMessage}</p> : null}
          </div>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {media.length === 0 ? (
          <p className="col-span-full rounded-xl border border-dashed border-[#d8cfc2] p-6 text-center text-sm text-[var(--bs-muted)]">
            No media yet. Add a product photo to bring the storefront to life.
          </p>
        ) : null}
        {media.map((item) => (
          <article
            key={item.id}
            className="overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-white"
          >
            <div className="aspect-[4/3] overflow-hidden bg-[#f4efe7]">
              {/^https?:\/\//i.test(item.publicPath) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.publicPath}
                  alt={item.altText ?? "Product media"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="grid h-full place-items-center p-4 text-center text-xs text-[var(--bs-muted)]">
                  {item.publicPath}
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
                      : "bg-[#fff7ea] text-[#8a5a12]"
                  }`}
                >
                  {item.status}
                </span>
              </div>
              <p className="mt-1 truncate text-[0.68rem] text-[var(--bs-muted)]">
                {item.publicPath}
              </p>
              {item.status !== "approved" ? (
                <button
                  type="button"
                  className="bs-btn bs-btn-light mt-2 px-3 py-1.5 text-xs"
                  disabled={busy}
                  onClick={() => void approve(item.id)}
                >
                  Approve
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
