"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function PersistOnboardingRoute({
  storefrontId,
  publicConfig,
  route,
  websiteUrl,
}: {
  storefrontId: string;
  publicConfig: Record<string, unknown>;
  route: "new_website" | "existing_website";
  websiteUrl: string | null;
}) {
  const router = useRouter();
  useEffect(() => {
    const storedRoute = publicConfig.websiteOnboardingRoute;
    const storedUrl = publicConfig.existingWebsiteUrl;
    if (storedRoute === route && (route !== "existing_website" || storedUrl === websiteUrl)) {
      return;
    }
    if (route !== "existing_website" || !websiteUrl) return;
    const nextConfig = {
      ...publicConfig,
      websiteOnboardingRoute: route,
      existingWebsiteUrl: websiteUrl,
      retainExistingWebsiteImagery: true,
    };
    void fetch(`/api/bomi/commerce/storefronts/${encodeURIComponent(storefrontId)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify({ publicConfig: nextConfig }),
    }).then((response) => {
      if (response.ok) router.refresh();
    });
  }, [publicConfig, route, router, storefrontId, websiteUrl]);
  return null;
}
