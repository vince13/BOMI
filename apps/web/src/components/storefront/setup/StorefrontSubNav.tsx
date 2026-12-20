"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function StorefrontSubNav({
  storefrontId,
  onboardingRoute = "new_website",
}: {
  storefrontId: string;
  onboardingRoute?: "new_website" | "existing_website";
}) {
  const pathname = usePathname();
  const base = `/storefront/${storefrontId}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/catalogue`, label: "Catalogue" },
    { href: `${base}/delivery`, label: "Delivery" },
    { href: `${base}/payments`, label: "Payments" },
    { href: `${base}/notifications`, label: "Notifications" },
    {
      href: `${base}/appearance`,
      label: onboardingRoute === "existing_website" ? "Website" : "Appearance",
    },
    { href: `${base}/preview`, label: onboardingRoute === "existing_website" ? "Commerce preview" : "Preview" },
  ];
  return (
    <nav aria-label="Storefront sections" className="flex gap-1 overflow-x-auto pb-1">
      {tabs.map((tab) => {
        const active = tab.href === base ? pathname === base : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`bs-tab ${active ? "bs-tab-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
