import Link from "next/link";
import { Card } from "@bomi/ui";

export default function RegisterPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="bomi-display text-3xl font-semibold">Invitation only</h1>
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        BOMI accounts are created by your organisation administrator. There is no public
        self-registration.
      </p>
      <div className="mt-8">
        <Card title="Have an invitation?">
          <p className="text-sm text-[var(--bomi-text-muted)]">
            Open the invitation email and follow the link to set your password. If the link has
            expired, ask your administrator to resend it.
          </p>
        </Card>
      </div>
      <p className="mt-6 text-sm">
        Already have access?{" "}
        <Link href="/login" className="underline">
          Sign in
        </Link>
      </p>
    </main>
  );
}
