"use client";

import { useState } from "react";

export function StorefrontImage({
  src,
  alt,
  className = "",
  label,
}: {
  src: string;
  alt: string;
  className?: string;
  label?: string;
}) {
  const [failed, setFailed] = useState(!src);
  if (failed) {
    return (
      <div
        aria-label={alt}
        role="img"
        className={`grid h-full min-h-40 w-full place-items-center bg-[linear-gradient(145deg,var(--sf-accent-soft),color-mix(in_srgb,var(--sf-accent)_28%,white))] ${className}`}
      >
        <span className="sf-serif px-6 text-center text-2xl text-[var(--sf-ink)]/55">
          {label ?? alt}
        </span>
      </div>
    );
  }
  return (
    <img src={src} alt={alt} loading="lazy" className={className} onError={() => setFailed(true)} />
  );
}
