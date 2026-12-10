import type { ReactNode } from "react";

type SurfaceCardProps = {
  children: ReactNode;
  className?: string;
  as?: "article" | "section" | "div";
  hover?: boolean;
  padding?: "md" | "lg";
};

export function SurfaceCard({
  children,
  className = "",
  as: Tag = "article",
  hover = false,
  padding = "md",
}: SurfaceCardProps) {
  const pad = padding === "lg" ? "p-5 sm:p-6" : "p-4 sm:p-5";
  const hoverCls = hover
    ? "transition-[border-color,box-shadow,transform] duration-200 hover:border-[var(--bomi-ink)] hover:shadow-[var(--bomi-shadow-md)] hover:-translate-y-px"
    : "";
  return (
    <Tag
      className={`rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] shadow-[var(--bomi-shadow-sm)] ${pad} ${hoverCls} ${className}`}
    >
      {children}
    </Tag>
  );
}