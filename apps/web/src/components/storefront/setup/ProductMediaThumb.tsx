"use client";

import { useEffect, useState } from "react";

export function ProductMediaThumb({
  mediaId,
  src,
  alt,
  className,
}: {
  mediaId: string;
  src: string;
  alt: string;
  className?: string;
}) {
  const [resolved, setResolved] = useState(/^https?:\/\//i.test(src) ? src : "");

  useEffect(() => {
    if (/^https?:\/\//i.test(src)) {
      setResolved(src);
      return;
    }
    let cancelled = false;
    void fetch(`/api/bomi/commerce/media/${encodeURIComponent(mediaId)}/preview`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: "{}",
    })
      .then(async (response) => {
        const payload = (await response.json()) as { url?: string };
        if (!cancelled && response.ok && payload.url) setResolved(payload.url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [mediaId, src]);

  if (!resolved) {
    return <div className={`grid h-full place-items-center text-[0.62rem] text-[var(--bs-muted)] ${className ?? ""}`}>Preview</div>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={resolved} alt={alt} className={className ?? "h-full w-full object-cover"} />
  );
}
