import Link from "next/link";
import { Card } from "@bomi/ui";
import { RegisterForm } from "../../components/RegisterForm";
import { registrationEnabled } from "../../lib/supabase-auth.server";

export default function RegisterPage() {
  const enabled = registrationEnabled();
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="bomi-display text-3xl font-semibold">Create your BOMI account</h1>
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        {enabled
          ? "Name, email and password — organisation access still requires administrator provisioning in BOMI."
          : "Self-service registration is disabled on this environment. Contact your organisation administrator."}
      </p>
      <div className="mt-8">
        <Card title="Register">
          {enabled ? (
            <RegisterForm />
          ) : (
            <p className="text-sm text-[var(--bomi-text-muted)]">
              Registration is not enabled. Sign in with an existing account after your administrator
              has linked your identity, or use operator assurance for engineering verification.
            </p>
          )}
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