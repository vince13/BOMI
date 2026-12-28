import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { FormDocument } from "../../../../../components/forms/FormDocument";
import { PrintButton } from "../../../../../components/forms/PrintButton";
import { formatDateTime } from "../../../../../lib/format";
import {
  formDecisionLabel,
  parseFormSchema,
  statusLabel,
  type FormRow,
  type FormTemplateRow,
} from "../../../../../lib/forms-schema";

export const dynamic = "force-dynamic";

export default async function FormPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [formResult, templates] = await Promise.all([
    apiGet<FormRow>(`/api/v1/forms/${encodeURIComponent(id)}`),
    apiGet<FormTemplateRow[]>("/api/v1/forms/templates"),
  ]);

  if (!formResult.ok) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <h1 className="text-2xl font-semibold">Form unavailable</h1>
        <p className="mt-2 text-sm">
          Code {formResult.code}. Nothing is printed outside your scope.
        </p>
        <Link href="/forms" className="mt-4 inline-block underline">
          Back to forms
        </Link>
      </main>
    );
  }

  const form = formResult.data;
  const template = templates.ok
    ? templates.data.find(
        (row) => row.code === form.template_code && row.version === form.template_version,
      )
    : undefined;
  const schema = parseFormSchema(template?.schema);
  const title = template?.title ?? form.template_code.replaceAll("_", " ");

  return (
    <main className="min-h-screen bg-white text-black print:min-h-0">
      <div className="mx-auto max-w-4xl px-6 py-8 print:px-0 print:py-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href={`/forms/${form.id}`} className="text-sm underline">
            Back to form
          </Link>
          <PrintButton />
        </div>

        <header className="border-b-2 border-black pb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em]">BOMI</p>
          <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm">
            {statusLabel(form.status)} · revision {form.revision} · template v
            {form.template_version}
          </p>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold uppercase">Scope</dt>
            <dd>{form.scope_type.replaceAll("_", " ")}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase">Created by</dt>
            <dd>
              {form.creator_name ?? "Team member"}
              {form.creator_position ? ` · ${form.creator_position}` : ""}
              {form.creator_email ? ` · ${form.creator_email}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase">Submitted</dt>
            <dd>{form.submitted_at ? formatDateTime(form.submitted_at) : "Not submitted"}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase">Decision</dt>
            <dd>
              {form.reviewed_at
                ? `${formDecisionLabel(form)} · ${formatDateTime(form.reviewed_at)}`
                : formDecisionLabel(form)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase">Total</dt>
            <dd>
              {form.total
                ? `${Number(form.total).toLocaleString()}${form.currency ? ` ${form.currency}` : ""}`
                : "–"}
            </dd>
          </div>
        </dl>

        <div className="mt-8">
          <FormDocument schema={schema} data={form.data} templateCode={form.template_code} />
        </div>

        <footer className="mt-10 border-t border-black pt-3 text-xs">
          <p>
            Generated from BOMI on {formatDateTime(new Date().toISOString())}. Approved forms are
            the retained source document; drafts are not evidence.
          </p>
          {form.review_reason ? <p className="mt-1">Review note: {form.review_reason}</p> : null}
          {form.void_reason ? <p className="mt-1">Void reason: {form.void_reason}</p> : null}
        </footer>
      </div>
    </main>
  );
}