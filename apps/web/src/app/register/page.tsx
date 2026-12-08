import Link from "next/link";
import { Card } from "@bomi/ui";
import { RegisterForm } from "../../components/RegisterForm";

export default function RegisterPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="bomi-display text-3xl font-semibold">Create your BOMI account</h1>
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        Name, email and password — no identity documents required for a standard account.
      </p>
      <div className="mt-8">
        <Card title="Register">
          <RegisterForm />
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