# Monitoring

OpenTelemetry is the instrumentation standard. No exporter is wired, because there is no chosen destination and no deployed process.

Until a destination is approved, operators use:

- The API host's logs, once that host exists.
- Vercel logs for the web application.
- Supabase logs, with the retention of the plan in force. Pro lists 7 days.
- Cloudflare logs for R2.

The first staging deployment needs one external place for errors, traces, and an alert when health checks fail. Sentry and Grafana Cloud are the obvious single-product candidates. Their current prices were not locked in this session, so neither is recommended as a purchase. Adding both would be the overlap the owner asked to avoid.

Logs must omit bearer tokens, R2 signatures, raw evidence, and national identity numbers.

The health routes on the web and API report that the process is up. They do not report revenue, stock, or any other business figure.

## 2 January 2027 hosted deployment update

The hosted BOMI API now enables `BOMI_DEPENDENCY_PROBE=1`, so `/health/operational` and `/health/dependencies` perform a real read-only database probe in addition to configuration checks.

An interim scheduled health monitor is deployed in `.github/workflows/hosted-health-monitor.yml` (every 10 minutes + manual dispatch). It probes BOMI API health/operational/dependencies, BOMI web `/api/health`, D Sams home and `/api/storefront/status`, writes a per-run summary table, and on failure opens/updates a GitHub issue in `vince13/BOMI` plus workflow failure notifications. Failure-path verification created and closed issue #14.

**Still pending owner decision:** an external OTEL/APM destination and credentials (`OTEL_EXPORTER_OTLP_ENDPOINT` remains unset; `otel_exporter=not_configured`). GitHub health checks/issues are an interim operational alert path, not a replacement for the owner-selected monitoring vendor, traces/dashboards or the ADR-011 OTLP export configuration. No vendor account, credential or paid monitoring service was created by this deployment.
