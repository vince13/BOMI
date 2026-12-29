"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type DocumentLink = {
  entity_type: string;
  entity_id: string;
  relation: string;
  created_at: string;
  display_label?: string;
  source_form_id?: string | null;
};

function linkLabel(entityType: string): string {
  const labels: Record<string, string> = {
    procurement_purchase_order: "Purchase order",
    procurement_order: "Order line",
    procurement_receipt: "Goods receipt",
    finance_invoice: "Invoice",
    finance_payment: "Payment",
    finance_journal: "Journal",
  };
  return labels[entityType] ?? "Linked record";
}

function linkHref(entityType: string): string {
  if (entityType.startsWith("procurement") || entityType === "procurement_purchase_order") {
    return "/procurement";
  }
  if (entityType.startsWith("finance")) return "/finance";
  return "/forms";
}

export function FormCanonicalPostingPanel({
  formId,
  status,
  postingError,
  revision,
  templateCode,
}: {
  formId: string;
  status: string;
  postingError?: string | null;
  revision: number;
  templateCode: string;
}) {
  const [links, setLinks] = useState<DocumentLink[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const loadLinks = useCallback(async () => {
    const response = await fetch(`/api/bomi/forms/${formId}/document-links`, {
      credentials: "same-origin",
      headers: { "x-bomi-request": "1" },
    });
    if (!response.ok) return;
    const payload = (await response.json()) as DocumentLink[];
    setLinks(Array.isArray(payload) ? payload : []);
  }, [formId]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks, status]);

  async function retryPosting() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/bomi/forms/${formId}/post-canonical`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ expectedRevision: revision }),
      });
      const payload = (await response.json()) as { message?: string; status?: string };
      if (!response.ok) {
        setMessage(payload.message ?? "Posting could not be completed.");
        return;
      }
      setMessage(payload.status === "posted" ? "Posted to operations." : "Posting updated.");
      window.location.reload();
    } catch {
      setMessage("Posting could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const showPosting =
    [
      "purchase_order",
      "goods_received_note",
      "supplier_invoice_control",
      "payment_voucher",
      "petty_cash",
    ].includes(templateCode) ||
    links.length > 0 ||
    status === "posting_failed" ||
    status === "approved_pending_posting" ||
    status === "posted";

  if (!showPosting) return null;

  return (
    <section className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Operational posting</h2>
      <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
        Approved financial forms create or link procurement and finance records. Posting is separate
        from review and requires operational permissions.
      </p>
      {postingError ? (
        <p role="alert" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {postingError}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="mt-3 text-sm text-[var(--bomi-text-muted)]">
          {message}
        </p>
      ) : null}
      {status === "posting_failed" || status === "approved_pending_posting" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void retryPosting()}
          className="bomi-btn-secondary bomi-focus-ring mt-3 disabled:opacity-50"
        >
          {busy ? "Posting…" : "Retry posting to operations"}
        </button>
      ) : null}
      {links.length > 0 ? (
        <ul className="mt-4 space-y-2 text-sm">
          {links.map((link) => (
            <li key={`${link.entity_type}:${link.entity_id}`}>
              <Link href={linkHref(link.entity_type)} className="font-medium text-[var(--bomi-copper)] underline">
                {link.display_label ?? linkLabel(link.entity_type)}
              </Link>
              <span className="text-[var(--bomi-text-muted)]"> · {link.relation.replaceAll("_", " ")}</span>
            </li>
          ))}
        </ul>
      ) : status === "posted" ? (
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">No links were recorded for this form.</p>
      ) : null}
    </section>
  );
}