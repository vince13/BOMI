import { promises as dns } from "node:dns";
import { isIP } from "node:net";
import {
  findAiProviderCatalogueEntry,
  type AiProviderKey,
  type AiProviderNetworkSettings,
} from "@bomi/validation";

export type AiEndpointPolicyErrorCode =
  | "endpoint_invalid"
  | "endpoint_not_https"
  | "endpoint_not_allowlisted"
  | "endpoint_private_network_blocked"
  | "endpoint_resolution_failed"
  | "endpoint_resolution_empty";

export class AiEndpointPolicyError extends Error {
  constructor(
    readonly code: AiEndpointPolicyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AiEndpointPolicyError";
  }
}

export interface ResolvedHostAddress {
  address: string;
  family: number;
}

export type HostResolver = (hostname: string) => Promise<readonly ResolvedHostAddress[]>;

export const DEFAULT_AI_ENDPOINT_TIMEOUT_MS = 20_000;
export const MAX_AI_ENDPOINT_TIMEOUT_MS = 60_000;
export const DEFAULT_AI_MAX_RESPONSE_BYTES = 512 * 1_024;
export const MAX_AI_RESPONSE_BYTES = 2_000_000;

export function defaultHostResolver(hostname: string): Promise<readonly ResolvedHostAddress[]> {
  return dns.lookup(hostname, { all: true, verbatim: true });
}

function ipv4Bytes(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value < 0 || value > 255) return null;
    bytes.push(value);
  }
  return bytes;
}

function isBlockedIpv4Bytes(bytes: readonly number[]): boolean {
  const [a = 0, b = 0, c = 0] = bytes;
  if (a === 0) return true; // current network
  if (a === 10) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local and cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // documentation
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // documentation
  if (a === 203 && b === 0 && c === 113) return true; // documentation
  if (a >= 224) return true; // multicast and reserved
  return false;
}

function ipv6Bytes(ip: string): number[] | null {
  const withoutZone = ip.split("%")[0] ?? "";
  if (withoutZone.includes(".")) {
    // Embedded IPv4 tail (for example ::ffff:127.0.0.1).
    const lastColon = withoutZone.lastIndexOf(":");
    if (lastColon < 0) return null;
    const v4 = ipv4Bytes(withoutZone.slice(lastColon + 1));
    if (!v4) return null;
    const head = withoutZone.slice(0, lastColon + 1);
    const replaced = `${head}${(((v4[0] ?? 0) << 8) | (v4[1] ?? 0)).toString(16)}:${(
      ((v4[2] ?? 0) << 8) |
      (v4[3] ?? 0)
    ).toString(16)}`;
    return ipv6Bytes(replaced);
  }
  const doubleColon = withoutZone.indexOf("::");
  const hasCompression = doubleColon >= 0;
  const left = hasCompression ? withoutZone.slice(0, doubleColon) : withoutZone;
  const right = hasCompression ? withoutZone.slice(doubleColon + 2) : "";
  const parseGroups = (part: string): number[] | null => {
    if (!part) return [];
    const groups = part.split(":");
    const result: number[] = [];
    for (const group of groups) {
      if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
      result.push(Number.parseInt(group, 16));
    }
    return result;
  };
  const leftGroups = parseGroups(left);
  const rightGroups = parseGroups(right);
  if (!leftGroups || !rightGroups) return null;
  const total = leftGroups.length + rightGroups.length;
  if (hasCompression) {
    if (total > 7) return null;
    const zeros = new Array<number>(8 - total).fill(0);
    return [...leftGroups, ...zeros, ...rightGroups];
  }
  if (total !== 8) return null;
  return [...leftGroups, ...rightGroups];
}

function isBlockedIpv6Bytes(bytes: readonly number[]): boolean {
  if (bytes.length !== 8) return true;
  const allZeroPrefix = (count: number) => bytes.slice(0, count).every((value) => value === 0);
  const b0 = bytes[0] ?? 0;
  const b1 = bytes[1] ?? 0;
  // Unspecified :: and loopback ::1.
  if (allZeroPrefix(7) && (bytes[7] === 0 || bytes[7] === 1)) return true;
  // IPv4-compatible and IPv4-mapped forms: reuse IPv4 checks for the tail.
  if (bytes.slice(0, 6).every((value) => value === 0)) {
    const v4 = [
      (bytes[6] ?? 0) >> 8,
      (bytes[6] ?? 0) & 0xff,
      (bytes[7] ?? 0) >> 8,
      (bytes[7] ?? 0) & 0xff,
    ];
    return isBlockedIpv4Bytes(v4);
  }
  if (bytes.slice(0, 5).every((value) => value === 0) && bytes[5] === 0xffff) {
    const v4 = [
      (bytes[6] ?? 0) >> 8,
      (bytes[6] ?? 0) & 0xff,
      (bytes[7] ?? 0) >> 8,
      (bytes[7] ?? 0) & 0xff,
    ];
    return isBlockedIpv4Bytes(v4);
  }
  if ((b0 & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((b0 & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((b0 & 0xffc0) === 0xfec0) return true; // deprecated site-local
  if ((b0 & 0xff00) === 0xff00) return true; // multicast
  if (b0 === 0x2001 && b1 === 0x0db8) return true; // documentation
  if (b0 === 0x2001 && b1 === 0x0002) return true; // benchmarking
  if (b0 === 0x0100 && bytes[1] === 0 && bytes[2] === 0 && bytes[3] === 0) return true; // discard
  if (b0 === 0x0064 && b1 === 0xff9b) return true; // NAT64 / well-known prefix
  if (b0 === 0x2002) return true; // 6to4 can embed private IPv4
  return false;
}

/** True for private, loopback, link-local, metadata, multicast or otherwise reserved IPs. */
export function isPrivateOrReservedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) {
    const bytes = ipv4Bytes(ip);
    return !bytes || isBlockedIpv4Bytes(bytes);
  }
  if (family === 6) {
    const bytes = ipv6Bytes(ip);
    return !bytes || isBlockedIpv6Bytes(bytes);
  }
  return true;
}

function normaliseHostname(hostname: string): string {
  const trimmed = hostname.trim().toLowerCase();
  return trimmed.startsWith("[") && trimmed.endsWith("]") ? trimmed.slice(1, -1) : trimmed;
}

const ALWAYS_BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "ip6-localhost",
  "ip6-loopback",
]);

function isAlwaysBlockedHostname(hostname: string): boolean {
  const host = hostname.replace(/\.$/, "");
  if (ALWAYS_BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".home.arpa")) {
    return true;
  }
  return false;
}

function networkLimits(settings: AiProviderNetworkSettings | undefined): {
  timeoutMs: number;
  maxResponseBytes: number;
} {
  return {
    timeoutMs: Math.min(
      MAX_AI_ENDPOINT_TIMEOUT_MS,
      Math.max(1_000, settings?.timeoutMs ?? DEFAULT_AI_ENDPOINT_TIMEOUT_MS),
    ),
    maxResponseBytes: Math.min(
      MAX_AI_RESPONSE_BYTES,
      Math.max(1_024, settings?.maxResponseBytes ?? DEFAULT_AI_MAX_RESPONSE_BYTES),
    ),
  };
}

export interface AiEndpointPolicyResult {
  url: URL;
  hostname: string;
  addresses: readonly string[];
  allowPrivateNetwork: boolean;
  timeoutMs: number;
  maxResponseBytes: number;
}

/**
 * Enforce HTTPS, explicit host allowlisting, DNS resolution and private/reserved
 * IP blocking. The transport must connect to one of the returned addresses, not
 * resolve the hostname a second time, to avoid DNS-rebinding bypasses.
 */
export async function assertAiEndpointAllowed(input: {
  endpointUrl: string;
  providerKey: AiProviderKey;
  network?: AiProviderNetworkSettings;
  resolveHost?: HostResolver;
}): Promise<AiEndpointPolicyResult> {
  let url: URL;
  try {
    url = new URL(input.endpointUrl);
  } catch {
    throw new AiEndpointPolicyError("endpoint_invalid", "Provider endpoint URL is not valid.");
  }
  if (url.protocol !== "https:") {
    throw new AiEndpointPolicyError("endpoint_not_https", "Provider endpoints must use HTTPS.");
  }
  if (url.username || url.password || url.hash) {
    throw new AiEndpointPolicyError(
      "endpoint_invalid",
      "Provider endpoint URL must not contain credentials or a fragment.",
    );
  }
  const catalogue = findAiProviderCatalogueEntry(input.providerKey);
  if (!catalogue) {
    throw new AiEndpointPolicyError("endpoint_invalid", "Provider adapter is not implemented.");
  }
  const hostname = normaliseHostname(url.hostname);
  if (!hostname) {
    throw new AiEndpointPolicyError("endpoint_invalid", "Provider endpoint host is missing.");
  }
  if (isAlwaysBlockedHostname(hostname)) {
    throw new AiEndpointPolicyError(
      "endpoint_private_network_blocked",
      "Provider endpoint host is not permitted.",
    );
  }

  const configuredHosts = input.network?.allowedHosts?.map(normaliseHostname) ?? [];
  let allowedHosts: string[];
  if (catalogue.defaultHost) {
    if (
      configuredHosts.length > 0 &&
      configuredHosts.some((host) => host !== catalogue.defaultHost)
    ) {
      throw new AiEndpointPolicyError(
        "endpoint_not_allowlisted",
        "Provider host does not match the approved provider host.",
      );
    }
    allowedHosts = [catalogue.defaultHost];
  } else {
    if (configuredHosts.length === 0) {
      throw new AiEndpointPolicyError(
        "endpoint_not_allowlisted",
        "Private endpoints require an explicit host allowlist.",
      );
    }
    allowedHosts = configuredHosts;
  }
  if (!allowedHosts.includes(hostname)) {
    throw new AiEndpointPolicyError(
      "endpoint_not_allowlisted",
      "Provider endpoint host is not in the connection allowlist.",
    );
  }
  const allowPrivateNetwork = input.network?.allowPrivateNetwork === true;
  if (allowPrivateNetwork && !catalogue.supportsPrivateEndpoint) {
    throw new AiEndpointPolicyError(
      "endpoint_not_allowlisted",
      "Private network access is only permitted for private endpoints with an explicit allowlist.",
    );
  }

  const literalFamily = isIP(hostname);
  let addresses: string[];
  if (literalFamily !== 0) {
    addresses = [hostname];
  } else {
    let resolved: readonly ResolvedHostAddress[];
    try {
      resolved = await (input.resolveHost ?? defaultHostResolver)(hostname);
    } catch {
      throw new AiEndpointPolicyError(
        "endpoint_resolution_failed",
        "Provider endpoint host could not be resolved.",
      );
    }
    addresses = resolved.map((entry) => entry.address);
    if (addresses.length === 0) {
      throw new AiEndpointPolicyError(
        "endpoint_resolution_empty",
        "Provider endpoint host resolved to no addresses.",
      );
    }
  }
  for (const address of addresses) {
    if (isPrivateOrReservedIp(address)) {
      if (!(allowPrivateNetwork && catalogue.supportsPrivateEndpoint)) {
        throw new AiEndpointPolicyError(
          "endpoint_private_network_blocked",
          "Provider endpoint resolves to a private or reserved network address.",
        );
      }
    }
  }
  return {
    url,
    hostname,
    addresses,
    allowPrivateNetwork,
    ...networkLimits(input.network),
  };
}

export function buildChatCompletionsUrl(baseEndpoint: string): string {
  let url: URL;
  try {
    url = new URL(baseEndpoint);
  } catch {
    throw new AiEndpointPolicyError("endpoint_invalid", "Provider endpoint URL is not valid.");
  }
  const trimmedPath = url.pathname.replace(/\/+$/, "");
  if (!trimmedPath.endsWith("/chat/completions")) {
    url.pathname = `${trimmedPath}/chat/completions`.replace(/\/{2,}/g, "/");
  }
  return url.toString();
}
