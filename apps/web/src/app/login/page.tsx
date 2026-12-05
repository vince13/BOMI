import { LoginForm } from "../../components/LoginForm";
export default function LoginPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-semibold">Sign in to BOMI</h1>
      <p className="mt-3 text-[var(--bomi-muted)]">
        Use an existing authorised HS256 session token and an active tenant. BOMI checks membership,
        permissions, and tenant isolation again on every operation.
      </p>
      <div className="mt-8">
        <LoginForm />
      </div>
      <p className="mt-6 text-sm text-[var(--bomi-muted)]">
        No account, token, tenant, or production environment is created here.
      </p>
    </main>
  );
}
