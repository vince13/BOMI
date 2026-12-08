import { Card } from "@bomi/ui";
import { CustomerLoginPanel } from "../../components/CustomerLoginPanel";
import { LoginForm } from "../../components/LoginForm";
import { customerAuthEnabled, registrationEnabled } from "../../lib/supabase-auth.server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next;
  const operator = params.mode === "operator";
  const customerAuth = customerAuthEnabled();
  const registration = registrationEnabled();
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="bomi-display text-3xl font-semibold">Sign in to BOMI</h1>
      <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
        BOMI is a commercial operations platform. Use email sign-in for everyday access, or the
        operator assurance path for engineering verification only.
      </p>
      <nav className="mt-6 flex gap-2 text-sm" aria-label="Sign-in mode">
        <a
          href="/login"
          className={`rounded-md border px-3 py-1.5 no-underline ${operator ? "border-[var(--bomi-border)]" : "border-[var(--bomi-ink)] bg-[var(--bomi-ink)] text-[#f4f1ea]"}`}
        >
          Customer
        </a>
        <a
          href="/login?mode=operator"
          className={`rounded-md border px-3 py-1.5 no-underline ${operator ? "border-[var(--bomi-ink)] bg-[var(--bomi-ink)] text-[#f4f1ea]" : "border-[var(--bomi-border)]"}`}
        >
          Operator assurance
        </a>
      </nav>
      <div className="mt-8 max-w-md">
        <Card title={operator ? "Operator assurance" : "Customer sign-in"}>
          {operator ? (
            <LoginForm nextPath={nextPath} />
          ) : (
            <CustomerLoginPanel enabled={customerAuth} registrationEnabled={registration} />
          )}
        </Card>
      </div>
    </main>
  );
}