export const CANONICAL_POSTING_TEMPLATES = new Set([
  "purchase_order",
  "goods_received_note",
  "supplier_invoice_control",
  "payment_voucher",
  "petty_cash",
]);

export function formRequiresCanonicalPosting(templateCode: string): boolean {
  return CANONICAL_POSTING_TEMPLATES.has(templateCode);
}

export const POSTING_IDEMPOTENCY_KEY = "canonical_v1";