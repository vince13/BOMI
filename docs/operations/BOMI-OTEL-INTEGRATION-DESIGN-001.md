# BOMI — OpenTelemetry Integration Design 001

**Date:** 8 December 2026.  
**ADR:** ADR-011. **Probe:** `otelExportConfigured()` — env presence only, not a pipeline.

---

## Goals

- Correlated traces across Nest API, worker, and (later) Next.js server routes.
- Metrics for HTTP 5xx rate, queue depth, presign failures.
- Logs remain JSON via `structuredLog()` with trace_id injection when OTEL active.

## Exporter (owner selects one)

| Destination | Env |
| ----------- | --- |
| OTLP HTTP | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS` (secret) |
| Service name | `OTEL_SERVICE_NAME=bomi-server` |

## Propagation

- W3C `traceparent` on inbound HTTP; forward on outbound pg/redis (future).
- Worker jobs carry `trace_id` in `JobEnvelope` payload extension (optional field when activated).

## Failure behaviour

- Exporter down → **degrade silently** after log warning; never block business requests.
- `/health/ready` `otel_exporter` remains configuration-only.
- `/health/dependencies` does **not** call vendor APIs.

## Redaction

No JWTs, presigned URLs, SQL text with PII, or evidence bytes in spans (per `monitoring.md`).

---

**SDK bootstrap is owner deploy configuration; design stays local until vendor approval.**