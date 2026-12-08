import { Card } from "@bomi/ui";
import { LoginForm } from "../../components/LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next;
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Sign in to BOMI</h1>
      <p className="mt-3 text-[var(--bomi-muted)]">
        Use an authorised HS256 operator token and active tenant membership. See the operator
        authentication runbook in the repository for minting and rotation. BOMI re-verifies session
        and tenant isolation on every operation.
      </p>
      <div className="mt-8 max-w-md">
        <Card title="Sign in">
          <LoginForm nextPath={nextPath} />
        </Card>
      </div>
      <p className="mt-6 text-sm">
        Need an account?{" "}
        <a href="/register" className="underline">
          Register
        </a>{" "}
        (when enabled). Operators may still use the{" "}
        <code className="text-xs">operator-authentication-runbook</code> interim flow.
      </p>
    </main>
  );
}
