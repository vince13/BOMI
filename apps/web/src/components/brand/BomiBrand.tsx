import Image from "next/image";
import Link from "next/link";

const MARK_SRC = "/brand/bomi/bomi-mark-transparent-96.png";
const WORDMARK_SRC = "/brand/bomi/bomi-wordmark.svg";

type BomiBrandProps = {
  href?: string;
  showTagline?: boolean;
  variant?: "sidebar" | "login" | "compact";
  className?: string;
};

function brandSizes(variant: BomiBrandProps["variant"]) {
  switch (variant) {
    case "login":
      return { mark: 0, wordmarkHeight: 36, showWordmarkImage: true };
    case "compact":
      return { mark: 28, wordmarkHeight: 20, showWordmarkImage: false };
    case "sidebar":
    default:
      return { mark: 36, wordmarkHeight: 22, showWordmarkImage: false };
  }
}

export function BomiBrand({
  href = "/",
  showTagline = false,
  variant = "sidebar",
  className = "",
}: BomiBrandProps) {
  const sizes = brandSizes(variant);

  return (
    <div className={className}>
      <Link href={href} className="bomi-focus-ring inline-block rounded-sm no-underline">
        <span className="inline-flex items-center gap-2.5">
          {sizes.mark > 0 ? (
            <Image
              src={MARK_SRC}
              alt=""
              width={sizes.mark}
              height={sizes.mark}
              className="shrink-0"
              priority={variant === "login"}
            />
          ) : null}
          {sizes.showWordmarkImage ? (
            <Image
              src={WORDMARK_SRC}
              alt="BOMI"
              width={200}
              height={sizes.wordmarkHeight}
              className="h-auto w-[12.5rem] max-w-none"
              priority
            />
          ) : (
            <span className="bomi-display text-lg font-semibold text-[var(--bomi-ink)]">BOMI</span>
          )}
        </span>
      </Link>
      {showTagline ? (
        <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          Run your business day to day
        </p>
      ) : null}
    </div>
  );
}