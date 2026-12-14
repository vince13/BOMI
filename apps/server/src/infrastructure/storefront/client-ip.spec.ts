import { resolveClientIp, type ClientIpRequest } from "./client-ip";

function request(remote: string | undefined, forwarded?: string): ClientIpRequest {
  return {
    socket: { remoteAddress: remote },
    headers: forwarded ? { "x-forwarded-for": forwarded } : {},
  };
}

describe("trusted proxy client IP resolution", () => {
  it("ignores x-forwarded-for unless the peer is a configured trusted proxy", () => {
    expect(
      resolveClientIp(request("198.51.100.10", "203.0.113.9"), {
        STOREFRONT_TRUSTED_PROXY_CIDRS: "10.0.0.0/8",
      }),
    ).toBe("198.51.100.10");
    expect(resolveClientIp(request("198.51.100.10", "203.0.113.9"), {})).toBe("198.51.100.10");
  });

  it("uses the forwarded client when the peer is trusted", () => {
    expect(
      resolveClientIp(request("10.0.0.7", "203.0.113.9"), {
        STOREFRONT_TRUSTED_PROXY_CIDRS: "10.0.0.0/8",
        STOREFRONT_TRUST_PROXY_HOPS: "1",
      }),
    ).toBe("203.0.113.9");
  });

  it("selects from the right for multiple trusted hops", () => {
    expect(
      resolveClientIp(request("10.0.0.7", "203.0.113.9, 10.0.0.8"), {
        STOREFRONT_TRUSTED_PROXY_CIDRS: "10.0.0.0/8",
        STOREFRONT_TRUST_PROXY_HOPS: "2",
      }),
    ).toBe("203.0.113.9");
  });

  it("normalizes IPv4-mapped peers and ignores invalid forwarded values", () => {
    expect(resolveClientIp(request("::ffff:127.0.0.1"), {})).toBe("127.0.0.1");
    expect(
      resolveClientIp(request("10.0.0.7", "not-an-ip"), {
        STOREFRONT_TRUSTED_PROXY_CIDRS: "10.0.0.0/8",
      }),
    ).toBe("10.0.0.7");
  });

  it("fails closed when trusted-proxy configuration is malformed", () => {
    expect(
      resolveClientIp(request("10.0.0.7", "203.0.113.9"), {
        STOREFRONT_TRUSTED_PROXY_CIDRS: "not-a-cidr",
      }),
    ).toBe("10.0.0.7");
  });
});
