import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { type Observable, tap } from "rxjs";
import { structuredLog } from "./structured-log";

export function safeHttpLogPath(url: string): string {
  return url
    .split("?")[0]
    .replace(/^(\/api\/v1\/moments\/public\/upload\/)[^/]+/, "$1:token")
    .replace(/^(\/api\/v1\/moments\/public\/shares\/)[^/]+/, "$1:token")
    .replace(/(\/sessions\/)[^/]+/, "$1:session");
}

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<{ method?: string; url?: string; headers?: Record<string, string> }>();
    const response = http.getResponse<{ statusCode?: number; setHeader?: (k: string, v: string) => void }>();
    const requestId = request.headers?.["x-request-id"]?.trim() || randomUUID();
    if (response.setHeader) {
      response.setHeader("x-request-id", requestId);
    }
    const started = Date.now();
    const path = request.url ?? "";
    return next.handle().pipe(
      tap({
        next: () => {
          structuredLog("info", "http.request", {
            request_id: requestId,
            method: request.method ?? "UNKNOWN",
            path: safeHttpLogPath(path),
            status: response.statusCode ?? 0,
            duration_ms: Date.now() - started,
          });
        },
        error: (error: unknown) => {
          structuredLog("error", "http.request_error", {
            request_id: requestId,
            method: request.method ?? "UNKNOWN",
            path: safeHttpLogPath(path),
            duration_ms: Date.now() - started,
            message: error instanceof Error ? error.message : String(error),
          });
        },
      }),
    );
  }
}