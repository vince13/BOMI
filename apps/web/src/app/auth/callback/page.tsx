"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
      const fragment = new URLSearchParams(hash);
      const query = new URLSearchParams(window.location.search);
      const accessToken = fragment.get("access_token");
      const fragmentError =
        fragment.get("error_description") ??
        fragment.get("error") ??
        query.get("error_description");
      if (!accessToken) {
        setError(
          fragmentError ??
            (query.get("code")
              ? "This invitation link uses a sign-in exchange this host cannot complete. Ask your administrator to resend the invitation."
              : "This invitation link is missing its token. Ask your administrator to resend it."),
        );
        return;
      }
      try {
        const response = await fetch("/api/auth/invite/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ accessToken }),
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { message?: string };
          if (!cancelled)
            setError(body.message ?? "This invitation link is invalid or has expired.");
          return;
        }
        if (!cancelled) router.replace("/auth/set-password");
      } catch {
        if (!cancelled) setError("The invitation service is unavailable. Try again.");
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="bomi-display text-3xl font-semibold">Accept your invitation</h1>
      {error ? (
        <div className="mt-6 space-y-4">
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
          <p className="text-sm">
            <Link href="/login" className="underline">
              Back to sign in
            </Link>
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]" role="status">
          Verifying your invitation…
        </p>
      )}
    </main>
  );
}
