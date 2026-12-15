import { isIP } from "node:net";

export const ALLOWED_MEDIA_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
] as const;

export function normalizeMediaContentType(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  return (ALLOWED_MEDIA_CONTENT_TYPES as readonly string[]).includes(normalized)
    ? normalized
    : null;
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
]);

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".home.arpa",
  ".lan",
  ".intranet",
  ".corp",
];

function hasControlOrWhitespace(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f || /\s/.test(character)) return true;
  }
  return false;
}

export type ExternalMediaUrlResult = { ok: true; url: URL } | { ok: false; reason: string };

/**
 * Validates externally hosted product image references without making any network request.
 * BOMI stores external URLs as references only; it never fetches, proxies or mirrors them.
 * The URL must be public HTTPS on the default port with no credentials and no IP literal.
 */
export function validateExternalMediaUrl(value: string): ExternalMediaUrlResult {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1024) {
    return {
      ok: false,
      reason: "External media URL is required and must be at most 1024 characters.",
    };
  }
  if (hasControlOrWhitespace(trimmed)) {
    return { ok: false, reason: "External media URL contains invalid characters." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "External media URL is not valid." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "External media must use an HTTPS URL." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: "External media URL must not contain credentials." };
  }
  if (parsed.port && parsed.port !== "443") {
    return { ok: false, reason: "External media URL must use the default HTTPS port." };
  }
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname || hostname.length > 253) {
    return { ok: false, reason: "External media URL hostname is not valid." };
  }
  const unbracketed =
    hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  if (isIP(unbracketed) !== 0) {
    return {
      ok: false,
      reason: "External media URL must use a public hostname, not an IP address.",
    };
  }
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix)) ||
    !hostname.includes(".")
  ) {
    return { ok: false, reason: "External media URL must use a public hostname." };
  }
  return { ok: true, url: parsed };
}
