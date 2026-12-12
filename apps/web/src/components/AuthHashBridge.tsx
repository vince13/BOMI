"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Supabase invite/recovery links return tokens in the URL fragment. Forward them once. */
export function AuthHashBridge() {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("access_token=")) {
      router.replace(`/auth/callback${hash}`);
    }
  }, [router]);
  return null;
}
