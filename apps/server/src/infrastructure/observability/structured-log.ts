/** JSON line suitable for aggregation; never pass secrets or raw JWTs. */
export function structuredLog(
  level: "info" | "warn" | "error",
  event: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    service: "bomi-server",
    ...fields,
  });
  if (level === "error") {
    console.error(line);
    return;
  }
  if (level === "warn") {
    console.warn(line);
    return;
  }
  console.log(line);
}

/** When OTEL_EXPORTER_OTLP_ENDPOINT is set, operators wire the SDK in deploy config (ADR-011). */
export function otelExportConfigured(env: { OTEL_EXPORTER_OTLP_ENDPOINT?: string }): boolean {
  return Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim());
}