import { Card } from "@bomi/ui";
import { AuthHashBridge } from "../../components/AuthHashBridge";
import { CustomerLoginPanel } from "../../components/CustomerLoginPanel";
import { LoginForm } from "../../components/LoginForm";
import { customerAuthEnabled, operatorLoginEnabled } from "../../lib/supabase-auth.server";
import { BomiBrand } from "../../components/brand/BomiBrand";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; mode?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next;
  const operatorAvailable = operatorLoginEnabled();
  const operator = params.mode === "operator" && operatorAvailable;
  const customerAuth = customerAuthEnabled();
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <BomiBrand variant="login" className="mb-6" />
      <h1 className="bomi-display text-3xl font-semibold">Sign in to BOMI</h1>
      <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
        BOMI is a commercial operations platform. Use email sign-in for everyday access, or the
        operator assurance path for engineering verification only.
      </p>
      {params.reason === "session" ? (
        <p
          role="status"
          className="mt-3 rounded border border-[var(--bomi-warn)]/40 bg-[color-mix(in_srgb,var(--bomi-warn)_10%,transparent)] p-3 text-sm"
        >
          Your session is no longer valid, or your access to this tenant has ended. Sign in again or
          ask an administrator to reactivate your membership.
        </p>
      ) : null}
      <nav className="mt-6 flex gap-2 text-sm" aria-label="Sign-in mode">
        <a
          href="/login"
          className={`rounded-md border px-3 py-1.5 no-underline ${operator ? "border-[var(--bomi-border)]" : "bomi-on-ink border-[var(--bomi-ink)] bg-[var(--bomi-ink)]"}`}
        >
          Customer
        </a>
        {operatorAvailable ? (
          <a
            href="/login?mode=operator"
            className={`rounded-md border px-3 py-1.5 no-underline ${operator ? "bomi-on-ink border-[var(--bomi-ink)] bg-[var(--bomi-ink)]" : "border-[var(--bomi-border)]"}`}
          >
            Operator assurance
          </a>
        ) : null}
      </nav>
      <AuthHashBridge />
      <div className="mt-8 max-w-md">
        <Card title={operator ? "Operator assurance" : "Customer sign-in"}>
          {operator ? (
            <LoginForm nextPath={nextPath} />
          ) : (
            <CustomerLoginPanel enabled={customerAuth} />
          )}
        </Card>
      </div>
    </main>
  );
}
