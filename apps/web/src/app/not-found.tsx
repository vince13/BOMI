import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        This route is not part of the BOMI operational workspace.
      </p>
      <p className="mt-6">
        <Link href="/" className="underline">
          Return to dashboard
        </Link>
      </p>
    </main>
  );
}