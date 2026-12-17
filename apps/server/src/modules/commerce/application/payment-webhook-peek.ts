/** Lightweight provider-reference extraction before signature verification (INT-01a2). */

export function peekPaymentWebhookProviderReference(
  providerKey: string,
  parsedBody: unknown,
): string | null {
  if (!parsedBody || typeof parsedBody !== "object") return null;
  const body = parsedBody as Record<string, unknown>;

  if (providerKey === "mock") {
    return typeof body.providerReference === "string" ? body.providerReference : null;
  }

  if (providerKey === "paystack") {
    const data = body.data;
    if (data && typeof data === "object") {
      const ref = (data as Record<string, unknown>).reference;
      if (typeof ref === "string" && ref.trim()) return ref.trim();
    }
  }

  if (providerKey === "moniepoint") {
    const ref =
      typeof body.paymentReference === "string"
        ? body.paymentReference
        : typeof body.transactionReference === "string"
          ? body.transactionReference
          : null;
    return ref?.trim() ? ref.trim() : null;
  }

  return null;
}