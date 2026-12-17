/**
 * Moniepoint POS webhook verification (WP4).
 *
 * Official POS subscription signature contract (header name, canonical input, algorithm)
 * was not retrievable from primary documentation during WP4 desk research
 * (docs.pos.moniepoint.com returned 403; Confluence requires login).
 *
 * Do NOT use Monnify's `monnify-signature` scheme — Moniepoint POS is a separate product.
 */

export type MoniepointWebhookVerificationState =
  | "blocked_pending_official_contract"
  | "mock_only"
  | "secret_configured_but_unverified";

export function moniepointWebhookVerificationState(
  secretConfigured: boolean,
  mockMode: boolean,
): MoniepointWebhookVerificationState {
  if (mockMode) return "mock_only";
  if (secretConfigured) return "secret_configured_but_unverified";
  return "blocked_pending_official_contract";
}

/** Fail-closed until Moniepoint POS publishes a verifiable signing contract. */
export function verifyMoniepointPosWebhook(
  _headers: Record<string, string | undefined>,
  _rawBody: string,
): boolean {
  return false;
}