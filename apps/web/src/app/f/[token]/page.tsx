import { requestBackendPublic } from "../../../lib/api.server";
import { PublicForm } from "../../../components/forms/PublicForm";
import { parseFormSchema, type FormData } from "../../../lib/forms-schema";

export const dynamic = "force-dynamic";

interface PublicFormPayload {
  form_id: string;
  template_code: string;
  template_version: number;
  title: string;
  schema: unknown;
  data: FormData;
  status: string;
  scope_type: string;
  scope_id: string | null;
  expires_at: string;
}

export default async function PublicFormPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await requestBackendPublic<PublicFormPayload>(
    `/api/v1/forms/public/${encodeURIComponent(token)}`,
  );

  return (
    <main className="min-h-screen bg-[var(--bomi-paper)] px-4 py-8 text-[var(--bomi-text)] sm:py-12">
      <div className="mx-auto w-full max-w-2xl">
        {!result.ok ? (
          <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--bomi-copper)]">
              BOMI
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-[var(--bomi-ink)]">
              This link is not available
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
              The link may have expired, been used already, or been replaced. Ask the business to
              send a new link.
            </p>
          </div>
        ) : (
          <PublicForm
            token={token}
            title={result.data.title}
            schema={parseFormSchema(result.data.schema)}
            initialData={
              typeof result.data.data === "object" && result.data.data !== null
                ? result.data.data
                : {}
            }
            expiresAt={result.data.expires_at}
          />
        )}
      </div>
    </main>
  );
}
