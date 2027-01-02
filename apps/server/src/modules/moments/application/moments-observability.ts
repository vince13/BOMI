import { structuredLog } from "../../../infrastructure/observability/structured-log";

const FORBIDDEN_LOG_KEY = /token|session_id|sessionid|object|bucket|secret|authorization|password|url|path|email|contact|credential/i;

export type MomentsOperationalField = string | number | boolean | null | undefined;

/**
 * Safe structured logging for Moments operational events. Drops any key that could
 * carry guest/share tokens, upload sessions, private object paths, secrets or contact data.
 */
export function sanitizeMomentsLogFields(
  fields: Record<string, MomentsOperationalField>,
): Record<string, MomentsOperationalField> {
  const safe: Record<string, MomentsOperationalField> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (FORBIDDEN_LOG_KEY.test(key)) continue;
    if (typeof value === "string") {
      safe[key] = value.replace(/[\r\n\t]+/g, " ").slice(0, 160);
    } else if (typeof value === "number") {
      safe[key] = Number.isFinite(value) ? value : null;
    } else if (typeof value === "boolean" || value === null || value === undefined) {
      safe[key] = value;
    }
  }
  return safe;
}

export function recordMomentsOperationalEvent(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, MomentsOperationalField> = {},
): void {
  structuredLog(level, event, sanitizeMomentsLogFields(fields));
}
