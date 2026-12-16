import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type NotificationRecipientChannel = "email" | "sms";

export function generateOptOutToken(): string {
  // 256 bits of CSPRNG material encoded as 43 URL-safe characters.
  return randomBytes(32).toString("base64url");
}

export function hashOptOutToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function notificationRecipientHashSecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const value = env.NOTIFICATION_RECIPIENT_HASH_SECRET?.trim();
  return value && value.length > 0 ? value : null;
}

function normalizeRecipient(channel: NotificationRecipientChannel, rawRecipient: string): string {
  const trimmed = rawRecipient.trim();
  if (channel === "email") return trimmed.toLowerCase();
  return trimmed.replace(/[^0-9]/g, "");
}

/**
 * Keyed HMAC-SHA256 suppression hash. The raw recipient is never persisted or logged.
 * The channel is bound into the message so the same phone/email value cannot collide
 * across channels.
 */
export function keyedRecipientHash(
  channel: NotificationRecipientChannel,
  rawRecipient: string,
  secret: string,
): string {
  const normalized = normalizeRecipient(channel, rawRecipient);
  return createHmac("sha256", secret)
    .update(`${channel}:${normalized}`, "utf8")
    .digest("hex");
}

export function maskRecipient(channel: NotificationRecipientChannel, rawRecipient: string): string {
  const trimmed = rawRecipient.trim();
  if (trimmed.length === 0) return "not provided";
  if (channel === "email") {
    const at = trimmed.indexOf("@");
    if (at > 0 && at < trimmed.length - 1) {
      return `${trimmed.slice(0, 1)}***@${trimmed.slice(at + 1, at + 1 + 190)}`;
    }
    return `***${trimmed.length > 2 ? trimmed.slice(-2) : ""}`;
  }
  const digits = trimmed.replace(/[^0-9]/g, "");
  return digits.length > 4 ? `***${digits.slice(-4)}` : "***";
}

export function safeHexEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  try {
    return timingSafeEqual(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
  } catch {
    return false;
  }
}
