import { isIP } from "node:net";
import https from "node:https";
import type { AiRawHttpResponse } from "./provider-adapters";

export interface SecureAiHttpRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
  maxResponseBytes: number;
  /** Validated addresses returned by assertAiEndpointAllowed. */
  addresses: readonly string[];
  signal?: AbortSignal;
}

export interface AiHttpTransport {
  postJson(request: SecureAiHttpRequest): Promise<AiRawHttpResponse>;
}

export class AiTransportError extends Error {
  constructor(
    readonly code:
      | "provider_timeout"
      | "provider_cancelled"
      | "provider_response_too_large"
      | "provider_network_error",
    readonly retryable: boolean,
  ) {
    super("The AI provider could not be reached.");
    this.name = "AiTransportError";
  }
}

/**
 * HTTPS transport that connects only to the addresses already validated by the
 * endpoint policy, validates certificates with rejectUnauthorized, never
 * follows redirects, enforces a total timeout and caps the response size.
 */
export class SecureAiHttpTransport implements AiHttpTransport {
  postJson(request: SecureAiHttpRequest): Promise<AiRawHttpResponse> {
    return new Promise((resolve, reject) => {
      const target = new URL(request.url);
      const isLiteral = isIP(target.hostname.replace(/^\[|\]$/g, "")) !== 0;
      if (!isLiteral && request.addresses.length === 0) {
        reject(new AiTransportError("provider_network_error", false));
        return;
      }
      if (request.signal?.aborted) {
        reject(new AiTransportError("provider_cancelled", false));
        return;
      }
      let settled = false;
      let timedOut = false;
      const finish = (error: unknown, value?: AiRawHttpResponse) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        request.signal?.removeEventListener("abort", onAbort);
        if (error) reject(error);
        else resolve(value as AiRawHttpResponse);
      };
      const fail = (error: AiTransportError) => {
        req.destroy();
        finish(error);
      };
      const onAbort = () => fail(new AiTransportError("provider_cancelled", false));
      request.signal?.addEventListener("abort", onAbort, { once: true });

      const validatedAddresses = request.addresses;
      const lookup = (
        _hostname: string,
        options: unknown,
        callback: (...args: unknown[]) => void,
      ) => {
        if (typeof options === "object" && options !== null && (options as { all?: boolean }).all) {
          callback(
            null,
            validatedAddresses.map((address) => ({
              address,
              family: isIP(address),
            })),
          );
          return;
        }
        const address = validatedAddresses[0];
        if (!address) {
          callback(new Error("No validated address"));
          return;
        }
        callback(null, address, isIP(address));
      };

      const req = https.request(
        {
          protocol: "https:",
          hostname: target.hostname,
          port: target.port || 443,
          path: `${target.pathname}${target.search}`,
          method: "POST",
          headers: {
            ...request.headers,
            "Content-Length": Buffer.byteLength(request.body, "utf8").toString(),
          },
          rejectUnauthorized: true,
          agent: false,
          ...(!isLiteral
            ? {
                servername: target.hostname,
                lookup: lookup as never,
              }
            : {}),
        },
        (response) => {
          const status = response.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            response.resume();
            finish(new AiTransportError("provider_network_error", false));
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer | string) => {
            const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
            size += buffer.length;
            if (size > request.maxResponseBytes) {
              response.destroy();
              fail(new AiTransportError("provider_response_too_large", false));
              return;
            }
            chunks.push(buffer);
          });
          response.on("error", () => fail(new AiTransportError("provider_network_error", true)));
          response.on("end", () => {
            const headers: Record<string, string | string[] | undefined> = {};
            for (const [key, value] of Object.entries(response.headers)) {
              headers[key.toLowerCase()] = value;
            }
            finish(null, {
              status,
              headers,
              bodyText: Buffer.concat(chunks).toString("utf8"),
            });
          });
        },
      );

      const timer = setTimeout(() => {
        timedOut = true;
        fail(new AiTransportError("provider_timeout", true));
      }, request.timeoutMs);
      req.on("error", () => {
        finish(
          new AiTransportError(timedOut ? "provider_timeout" : "provider_network_error", true),
        );
      });
      req.write(request.body, "utf8");
      req.end();
    });
  }
}
