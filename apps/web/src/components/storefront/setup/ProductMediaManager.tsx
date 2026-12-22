"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import { MAX_PRODUCT_IMAGES } from "../../../lib/storefront-catalogue-client";
import { ProductMediaThumb } from "./ProductMediaThumb";

interface ProductImage {
  mediaId: string;
  publicPath: string;
  altText: string | null;
  status: string;
  position: number;
}

function contentTypeFor(url: string, fallback = "image/jpeg"): string {
  if (/\.png(\?|$)/i.test(url)) return "image/png";
  if (/\.webp(\?|$)/i.test(url)) return "image/webp";
  if (/\.gif(\?|$)/i.test(url)) return "image/gif";
  if (/\.avif(\?|$)/i.test(url)) return "image/avif";
  return fallback;
}

export function ProductMediaManager({
  businessId,
  productId,
  productName,
  images,
}: {
  businessId: string;
  productId: string;
  productName: string;
  images: readonly ProductImage[];
}) {
  const router = useRouter();
  const toast = useToast();
  const ordered = useMemo(
    () =>
      [...images]
        .filter((image) => image.status !== "withdrawn" && image.status !== "rejected")
        .sort((left, right) => left.position - right.position),
    [images],
  );
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [altText, setAltText] = useState("");
  const [replaceId, setReplaceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function api(path: string, body: unknown, method = "POST") {
    const response = await fetch(path, {
      method,
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { id?: string; message?: string };
    if (!response.ok) throw new Error(payload.message ?? "The image change could not be saved.");
    return payload;
  }

  async function link(mediaId: string, position: number) {
    await api(`/api/bomi/commerce/products/${encodeURIComponent(productId)}/media`, {
      mediaId,
      position,
    });
  }

  async function retire(image: ProductImage) {
    if (image.status === "pending") {
      await api(`/api/bomi/commerce/media/${image.mediaId}/reject`, {});
      return;
    }
    if (image.status === "approved") {
      await api(`/api/bomi/commerce/media/${image.mediaId}/withdraw`, {});
    }
  }

  async function addExternal(publicPath: string, alt: string, position: number) {
    const media = await api("/api/bomi/commerce/media", {
      businessId,
      bucket: "external",
      objectKey: `external/${productId}/${Date.now()}`,
      publicPath,
      contentType: contentTypeFor(publicPath),
      altText: alt || productName,
      rightsNote: "Added by the business representative.",
      visibility: "public",
    });
    if (!media.id) throw new Error("The image record was not created.");
    await link(media.id, position);
    return media.id;
  }

  const atImageLimit = !replaceId && ordered.length >= MAX_PRODUCT_IMAGES;

  async function saveUrl(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (atImageLimit) {
      setError(`This product already has ${MAX_PRODUCT_IMAGES} photos. Remove or replace one first.`);
      return;
    }
    if (!/^https:\/\//i.test(url.trim())) {
      setError("Enter a public HTTPS image URL.");
      return;
    }
    setBusy(true);
    try {
      const replacing = ordered.find((image) => image.mediaId === replaceId);
      await addExternal(url.trim(), altText.trim(), replacing?.position ?? ordered.length);
      if (replacing) await retire(replacing);
      toast.success(replacing ? "Image replaced. Other photographs were kept." : "Image added to this product.");
      setUrl("");
      setAltText("");
      setReplaceId("");
      router.refresh();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The image could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    if (atImageLimit) {
      setError(`This product already has ${MAX_PRODUCT_IMAGES} photos. Remove or replace one first.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("businessId", businessId);
      form.set("file", file);
      form.set("altText", altText.trim() || file.name);
      const uploadResponse = await fetch("/api/bomi-media-upload", {
        method: "POST",
        headers: { "x-bomi-request": "1" },
        body: form,
      });
      const media = (await uploadResponse.json()) as { id?: string; message?: string };
      if (!uploadResponse.ok || !media.id) {
        throw new Error(media.message ?? "Image upload is not configured. Add an HTTPS image URL instead.");
      }
      const replacing = ordered.find((image) => image.mediaId === replaceId);
      await link(media.id, replacing?.position ?? ordered.length);
      if (replacing) await retire(replacing);
      toast.success("Uploaded image linked to this product. Approval is still pending.");
      setReplaceId("");
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The upload could not complete.");
    } finally {
      setBusy(false);
    }
  }

  async function move(mediaId: string, direction: -1 | 1) {
    const index = ordered.findIndex((image) => image.mediaId === mediaId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    setBusy(true);
    setError("");
    try {
      const next = [...ordered];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      for (const [position, image] of next.entries()) {
        await link(image.mediaId, position);
      }
      toast.success("Image order updated.");
      router.refresh();
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : "The image order could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function makePrimary(mediaId: string) {
    setBusy(true);
    setError("");
    try {
      const next = [
        ordered.find((image) => image.mediaId === mediaId)!,
        ...ordered.filter((image) => image.mediaId !== mediaId),
      ];
      for (const [position, image] of next.entries()) {
        await link(image.mediaId, position);
      }
      toast.success("Primary image updated.");
      router.refresh();
    } catch (primaryError) {
      setError(primaryError instanceof Error ? primaryError.message : "The primary image could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(image: ProductImage) {
    setBusy(true);
    setError("");
    try {
      await retire(image);
      toast.success("Image removed from this product. Other photographs were kept.");
      router.refresh();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "The image could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" onClick={() => setOpen(true)}>
        Manage images
      </button>
    );
  }

  return (
    <div className="mt-3 grid min-w-0 max-w-full gap-3 rounded-xl border border-[var(--bs-line)] bg-white p-3">
      <p className="text-xs text-[var(--bs-muted)]">
        {ordered.length} of {MAX_PRODUCT_IMAGES} image{ordered.length === 1 ? "" : "s"} linked to {productName}. The
        first image is primary.
      </p>
      <div className="grid min-w-0 gap-2">
        {ordered.map((image, index) => (
          <article key={image.mediaId} className="grid min-w-0 gap-2 rounded-xl border border-[var(--bs-line)] p-2 sm:grid-cols-[72px_minmax(0,1fr)]">
            <div className="h-16 overflow-hidden rounded-lg bg-[#f2e4da] sm:h-full">
              <ProductMediaThumb
                mediaId={image.mediaId}
                src={image.publicPath}
                alt={image.altText || productName}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold">
                {index === 0 ? "Primary" : `Image ${index + 1}`} · {image.status}
              </p>
              <p className="break-words text-[0.68rem] text-[var(--bs-muted)]">{image.altText || productName}</p>
              <p className="break-all text-[0.68rem] text-[var(--bs-muted)]">{image.publicPath}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" disabled={busy || index === 0} onClick={() => void makePrimary(image.mediaId)}>
                  Make primary
                </button>
                <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" disabled={busy || index === 0} onClick={() => void move(image.mediaId, -1)}>
                  Move up
                </button>
                <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" disabled={busy || index === ordered.length - 1} onClick={() => void move(image.mediaId, 1)}>
                  Move down
                </button>
                <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" disabled={busy} onClick={() => setReplaceId(image.mediaId)}>
                  Replace
                </button>
                <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" disabled={busy} onClick={() => void remove(image)}>
                  Remove
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <form onSubmit={saveUrl} className="grid gap-2">
        <label className="bs-label">
          {replaceId ? "Replacement image URL" : "Add image URL"}
          <input className="bs-input mt-1" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://dsamsovenandtable.com/images/jollof-rice.jpg" />
        </label>
        <label className="bs-label">
          Alt text
          <input className="bs-input mt-1" value={altText} onChange={(event) => setAltText(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="bs-btn bs-btn-primary px-3 py-2 text-xs" disabled={busy || atImageLimit}>
            {replaceId ? "Replace image" : "Add image"}
          </button>
          <label
            className={`bs-btn bs-btn-light px-3 py-2 text-xs ${atImageLimit ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
          >
            Upload image
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={atImageLimit}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </label>
          {replaceId ? (
            <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" onClick={() => setReplaceId("")}>
              Cancel replace
            </button>
          ) : null}
          <button type="button" className="bs-btn bs-btn-light px-3 py-2 text-xs" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-[#8c2424]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
