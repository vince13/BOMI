import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { HealthResponse } from "@bomi/contracts";
import { isGrantablePermissionCode } from "../modules/organisation/application/permission-grant-table";
import { probeDatabaseConnection } from "../infrastructure/health/dependency-probe";
import { otelExportConfigured } from "../infrastructure/observability/structured-log";
import { readR2Configuration } from "../infrastructure/storage/r2-object-storage";
import { recruitmentBucketConfiguration } from "../modules/recruitment/application/recruitment-storage";

/** Environment variables present – not proof that dependencies are reachable. */
export interface ConfigurationReadinessResponse {
  status: "ok" | "degraded";
  service: "bomi-server";
  kind: "configuration";
  checks: Record<
    string,
    "ok" | "not_configured" | "missing" | "enabled" | "disabled" | "dedicated" | "shared_private"
  >;
}

export interface OperationalReadinessResponse {
  status: "ok" | "degraded" | "not_probed";
  service: "bomi-server";
  kind: "operational";
  configuration: ConfigurationReadinessResponse["checks"];
  dependencies: DependencyReadinessResponse["checks"];
}

export interface DependencyReadinessResponse {
  status: "ok" | "degraded" | "not_probed";
  service: "bomi-server";
  kind: "dependency";
  checks: {
    database: {
      state: "not_probed" | "ok" | "failed" | "not_configured";
      latencyMs?: number;
      detail?: string;
    };
  };
}

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Get()
  @ApiOkResponse({ description: "Process is running. This is not a business metric." })
  getHealth(): HealthResponse {
    return {
      status: "ok",
      service: "bomi-server",
      packageId: "BOMI-IMPL-001",
    };
  }

  @Get("grant-routing")
  @ApiOkResponse({
    description:
      "Read-only probe that commerce and recruitment catalogue codes map to grant tables. Not an auth bypass.",
  })
  getGrantRoutingProbe(): {
    status: "ok";
    service: "bomi-server";
    kind: "grant_routing_probe";
    buildCommit: string | null;
    checks: {
      commerce_storefront_write_grantable: boolean;
      recruitment_read_grantable: boolean;
      apps_install_grantable: boolean;
    };
  } {
    return {
      status: "ok",
      service: "bomi-server",
      kind: "grant_routing_probe",
      buildCommit: process.env.RENDER_GIT_COMMIT?.trim() || null,
      checks: {
        commerce_storefront_write_grantable: isGrantablePermissionCode(
          "commerce.storefront.write",
        ),
        recruitment_read_grantable: isGrantablePermissionCode("recruitment.read"),
        apps_install_grantable: isGrantablePermissionCode("apps.install"),
      },
    };
  }

  @Get("ready")
  @ApiOkResponse({
    description:
      "Configuration readiness only (env vars). Does not prove database, R2, or workers are reachable.",
  })
  getConfigurationReadiness(): ConfigurationReadinessResponse {
    const databaseUrl =
      process.env.DATABASE_URL_APP?.trim() || process.env.DATABASE_URL?.trim();
    const r2 = readR2Configuration({
      R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
      R2_BUCKET: process.env.R2_BUCKET,
    });
    const otel = otelExportConfigured({
      OTEL_EXPORTER_OTLP_ENDPOINT: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
    });
    const recruitmentBucket = recruitmentBucketConfiguration();
    const checks: ConfigurationReadinessResponse["checks"] = {
      database_url: databaseUrl ? "ok" : "missing",
      r2_credentials: r2.ok ? "ok" : "not_configured",
      otel_exporter: otel ? "ok" : "not_configured",
      recruitment_public_ingress:
        process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS === "1" ? "enabled" : "disabled",
      recruitment_test_ingress:
        process.env.BOMI_RECRUITMENT_TEST_INGRESS === "1" ? "enabled" : "disabled",
      recruitment_cv_storage: recruitmentBucket.r2Configured ? "ok" : "not_configured",
      recruitment_cv_bucket: recruitmentBucket.dedicated
        ? "dedicated"
        : recruitmentBucket.r2Configured
          ? "shared_private"
          : "not_configured",
    };
    const degraded = checks.database_url === "missing";
    return {
      status: degraded ? "degraded" : "ok",
      service: "bomi-server",
      kind: "configuration",
      checks,
    };
  }

  @Get("operational")
  @ApiOkResponse({
    description: "Configuration plus dependency probes when BOMI_DEPENDENCY_PROBE=1.",
  })
  async getOperationalReadiness(): Promise<OperationalReadinessResponse> {
    const configuration = this.getConfigurationReadiness();
    const dependencies = await this.dependencyReadiness();
    const status =
      configuration.status === "degraded" || dependencies.status === "degraded"
        ? "degraded"
        : dependencies.status === "not_probed"
          ? "not_probed"
          : "ok";
    return {
      status,
      service: "bomi-server",
      kind: "operational",
      configuration: configuration.checks,
      dependencies: dependencies.checks,
    };
  }

  @Get("dependencies")
  @ApiOkResponse({
    description:
      "Live dependency probes when BOMI_DEPENDENCY_PROBE=1. Otherwise returns not_probed.",
  })
  async getDependencyReadiness(): Promise<DependencyReadinessResponse> {
    return this.dependencyReadiness();
  }

  private async dependencyReadiness(): Promise<DependencyReadinessResponse> {
    const probe = await probeDatabaseConnection({
      BOMI_DEPENDENCY_PROBE: process.env.BOMI_DEPENDENCY_PROBE,
      DATABASE_URL: process.env.DATABASE_URL,
      DATABASE_URL_APP: process.env.DATABASE_URL_APP,
    });
    if (probe.ok === false && probe.reason === "not_enabled") {
      return {
        status: "not_probed",
        service: "bomi-server",
        kind: "dependency",
        checks: { database: { state: "not_probed" } },
      };
    }
    if (probe.ok === false && probe.reason === "missing_url") {
      return {
        status: "degraded",
        service: "bomi-server",
        kind: "dependency",
        checks: { database: { state: "not_configured" } },
      };
    }
    if (probe.ok === false) {
      return {
        status: "degraded",
        service: "bomi-server",
        kind: "dependency",
        checks: {
          database: { state: "failed", detail: probe.detail },
        },
      };
    }
    return {
      status: "ok",
      service: "bomi-server",
      kind: "dependency",
      checks: { database: { state: "ok", latencyMs: probe.latencyMs } },
    };
  }
}
