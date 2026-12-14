import { BlockList, isIP } from "node:net";

export interface ClientIpRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
  headers: Record<string, string | string[] | undefined>;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function normalizeIp(value: string | undefined): string | null {
  if (!value) return null;
  let candidate = value.trim();
  if (!candidate) return null;
  if (candidate.startsWith("[") && candidate.endsWith("]")) {
    candidate = candidate.slice(1, -1);
  }
  if (candidate.toLowerCase().startsWith("::ffff:")) {
    const mapped = candidate.slice(7);
    if (isIP(mapped) === 4) candidate = mapped;
  }
  const family = isIP(candidate);
  if (family === 0) return null;
  return candidate;
}

function parseTrustedProxies(value: string | undefined): BlockList | null {
  const entries = value
    ?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!entries || entries.length === 0) return null;
  const list = new BlockList();
  for (const entry of entries) {
    const [address, prefix] = entry.split("/");
    const family = isIP(address ?? "");
    if (family === 0) return null;
    const type = family === 6 ? "ipv6" : "ipv4";
    if (prefix === undefined) {
      list.addAddress(address, type);
      continue;
    }
    const prefixNumber = Number.parseInt(prefix, 10);
    const maxPrefix = family === 6 ? 128 : 32;
    if (!Number.isFinite(prefixNumber) || prefixNumber < 0 || prefixNumber > maxPrefix) {
      return null;
    }
    list.addSubnet(address, prefixNumber, type);
  }
  return list;
}

function isTrustedProxy(list: BlockList, address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  return list.check(address, family === 6 ? "ipv6" : "ipv4");
}

/**
 * Resolves the client IP without trusting arbitrary forwarding headers.
 *
 * - Default: the socket peer address is used and `x-forwarded-for` is ignored.
 * - Forwarded headers are used only when the socket peer matches
 *   `STOREFRONT_TRUSTED_PROXY_CIDRS`.
 * - `STOREFRONT_TRUST_PROXY_HOPS` defaults to 1 and selects from the right of
 *   the forwarded chain.
 * - Invalid config fails closed to the socket address.
 */
export function resolveClientIp(
  request: ClientIpRequest,
  env: Record<string, string | undefined> = process.env,
): string {
  const remote = normalizeIp(request.socket?.remoteAddress ?? request.ip);
  if (!remote) return "unknown";

  const trusted = parseTrustedProxies(env.STOREFRONT_TRUSTED_PROXY_CIDRS);
  if (!trusted || !isTrustedProxy(trusted, remote)) {
    return remote;
  }

  const forwarded = headerValue(request.headers["x-forwarded-for"]);
  if (!forwarded) return remote;
  const chain = forwarded
    .split(",")
    .map((entry) => normalizeIp(entry))
    .filter((entry): entry is string => entry !== null);
  if (chain.length === 0) return remote;

  const configuredHops = Number.parseInt(env.STOREFRONT_TRUST_PROXY_HOPS ?? "1", 10);
  const hops = Number.isFinite(configuredHops) ? Math.min(10, Math.max(1, configuredHops)) : 1;
  const index = Math.max(0, chain.length - hops);
  return chain[index] ?? remote;
}
