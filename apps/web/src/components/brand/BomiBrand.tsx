import Image from "next/image";
import Link from "next/link";

/** Squircle app icon from Bomi_Logo.png (navy field preserved). */
const ICON_SRC = "/brand/bomi/bomi-icon-96.png";

type BomiBrandProps = {
  href?: string;
  showTagline?: boolean;
  variant?: "sidebar" | "login" | "compact";
  className?: string;
};

function brandSizes(variant: BomiBrandProps["variant"]) {
  switch (variant) {
    case "login":
      return { icon: 56 };
    case "compact":
      return { icon: 28 };
    case "sidebar":
    default:
      return { icon: 40 };
  }
}

export function BomiBrand({
  href = "/",
  showTagline = false,
  variant = "sidebar",
  className = "",
}: BomiBrandProps) {
  const { icon } = brandSizes(variant);

  return (
    <div className={className}>
      <Link href={href} className="bomi-focus-ring inline-block rounded-sm no-underline">
        <span className="inline-flex items-center gap-2.5">
          <Image
            src={ICON_SRC}
            alt=""
            width={icon}
            height={icon}
            className="shrink-0 rounded-[22%]"
            priority={variant === "login"}
          />
          <span className="bomi-display text-lg font-semibold text-[var(--bomi-ink)]">BOMI</span>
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