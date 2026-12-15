import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { DatabasePool } from "../database/database-pool";
import { MediaMaintenanceDatabasePool } from "../database/media-maintenance-database-pool";
import { structuredLog } from "../observability/structured-log";
import {
  cleanupStorefrontSecurityState,
  securityCleanupOptionsFromEnv,
} from "../../modules/commerce/application/security";
import {
  cleanupExpiredQuarantineAcrossTenants,
  quarantineRetentionHours,
} from "../../modules/commerce/application/media-lifecycle";
import {
  createR2MediaStorageFromEnv,
  type CommerceMediaStorage,
} from "../storage/r2-media-storage";

const DEFAULT_INTERVAL_MINUTES = 60;

function intervalMinutes(env: NodeJS.ProcessEnv): number {
  const parsed = Number.parseInt(env.STOREFRONT_SECURITY_CLEANUP_INTERVAL_MINUTES ?? "", 10);
  if (!Number.isFinite(parsed)) return DEFAULT_INTERVAL_MINUTES;
  if (parsed <= 0) return 0;
  return Math.min(1440, Math.max(5, parsed));
}

@Injectable()
export class StorefrontSecurityMaintenanceService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly database: DatabasePool,
    private readonly mediaMaintenanceDatabase: MediaMaintenanceDatabasePool,
  ) {}

  onModuleInit(): void {
    const minutes = intervalMinutes(process.env);
    if (minutes === 0) {
      structuredLog("info", "storefront.security_cleanup_disabled");
      return;
    }
    this.timer = setInterval(() => void this.runOnce(), minutes * 60_000);
    this.timer.unref();
    structuredLog("info", "storefront.security_cleanup_scheduled", { interval_minutes: minutes });
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runOnce(): Promise<void> {
    if (this.running) return;
    this.running = true;
    let connection: Awaited<ReturnType<DatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      const client = connection.client;
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_app");
      const result = await cleanupStorefrontSecurityState(
        client,
        securityCleanupOptionsFromEnv(process.env),
      );
      await client.query("COMMIT");
      structuredLog("info", "storefront.security_cleanup", {
        deleted_nonces: result.deletedNonces,
        deleted_rate_limits: result.deletedRateLimits,
        deleted_auth_events: result.deletedAuthEvents,
      });
      connection.release(false);
      connection = null;
      await this.runMediaQuarantineCleanup();
    } catch (error) {
      destroy = true;
      if (connection) {
        try {
          await connection.client.query("ROLLBACK");
        } catch {
          // The transaction may already be closed.
        }
      }
      structuredLog("error", "storefront.security_cleanup_failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      connection?.release(destroy);
      this.running = false;
    }
  }

  private async runMediaQuarantineCleanup(): Promise<void> {
    if (!this.mediaMaintenanceDatabase.isConfigured()) {
      structuredLog("info", "storefront.media_quarantine_cleanup_skipped", {
        reason: "maintenance_database_not_configured",
      });
      return;
    }
    const storage = createR2MediaStorageFromEnv(process.env);
    if ("ok" in storage) {
      structuredLog("info", "storefront.media_quarantine_cleanup_skipped", {
        reason: "not_configured",
      });
      return;
    }
    let connection: Awaited<ReturnType<MediaMaintenanceDatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.mediaMaintenanceDatabase.acquire();
      const client = connection.client;
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_media_maintenance");
      const result = await cleanupExpiredQuarantineAcrossTenants(client, {
        retentionHours: quarantineRetentionHours(process.env),
        storage: storage as CommerceMediaStorage,
      });
      await client.query("COMMIT");
      structuredLog("info", "storefront.media_quarantine_cleanup", {
        scanned: result.scanned,
        withdrawn: result.withdrawn,
        failed: result.failed,
        skipped: result.skipped,
      });
    } catch (error) {
      destroy = true;
      if (connection) {
        try {
          await connection.client.query("ROLLBACK");
        } catch {
          // The transaction may already be closed.
        }
      }
      structuredLog("error", "storefront.media_quarantine_cleanup_error", {
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      connection?.release(destroy);
    }
  }
}
