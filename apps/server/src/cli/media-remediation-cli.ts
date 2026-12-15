import { writeFileSync } from "node:fs";
import { Client } from "pg";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import {
  createR2MediaStorageFromEnv,
  type CommerceMediaStorage,
} from "../infrastructure/storage/r2-media-storage";
import {
  remediateLegacyPublicMedia,
  type LegacyRemediationReport,
  type VerifyAnonymousAccess,
} from "../modules/commerce/application/media-remediation";
import { inventoryMediaBucketOrphans } from "../modules/commerce/application/media-orphan-inventory";

export type MediaRemediationCliMode = "dry_run" | "apply" | "orphan_inventory";

export interface MediaRemediationCliOptions {
  mode: MediaRemediationCliMode;
  reportPath?: string;
  limit: number;
  confirmPublicBucket?: string;
}

export function parseMediaRemediationArgs(argv: readonly string[]): MediaRemediationCliOptions {
  let dryRun = false;
  let apply = false;
  let orphanInventory = false;
  let reportPath: string | undefined;
  let limit = 500;
  let confirmPublicBucket: string | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]!;
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--apply") {
      apply = true;
    } else if (arg === "--orphan-inventory") {
      orphanInventory = true;
    } else if (arg === "--report") {
      const value = argv[index + 1];
      if (!value) throw new Error("--report requires a file path");
      reportPath = value;
      index += 1;
    } else if (arg.startsWith("--report=")) {
      reportPath = arg.slice("--report=".length);
    } else if (arg === "--limit") {
      const value = Number.parseInt(argv[index + 1] ?? "", 10);
      if (!Number.isInteger(value) || value < 1 || value > 2000) {
        throw new Error("--limit must be an integer between 1 and 2000");
      }
      limit = value;
      index += 1;
    } else if (arg.startsWith("--limit=")) {
      const value = Number.parseInt(arg.slice("--limit=".length), 10);
      if (!Number.isInteger(value) || value < 1 || value > 2000) {
        throw new Error("--limit must be an integer between 1 and 2000");
      }
      limit = value;
    } else if (arg === "--confirm-public-bucket") {
      const value = argv[index + 1];
      if (!value) throw new Error("--confirm-public-bucket requires a bucket name");
      confirmPublicBucket = value;
      index += 1;
    } else if (arg.startsWith("--confirm-public-bucket=")) {
      confirmPublicBucket = arg.slice("--confirm-public-bucket=".length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (apply && dryRun) throw new Error("Use either --dry-run or --apply, not both");
  if (apply && orphanInventory) {
    throw new Error("--orphan-inventory is dry-run only and cannot be combined with --apply");
  }
  if (apply && !confirmPublicBucket) {
    throw new Error("--apply requires --confirm-public-bucket <COMMERCE_PUBLIC_MEDIA_BUCKET>");
  }
  return {
    mode: orphanInventory ? "orphan_inventory" : apply ? "apply" : "dry_run",
    reportPath,
    limit,
    confirmPublicBucket,
  };
}

function mediaBucketConfiguration(env: Record<string, string | undefined>): {
  publicBucket: string;
  quarantineBucket: string;
  quarantineSharedWithEvidence: boolean;
} {
  const publicBucket = env.COMMERCE_PUBLIC_MEDIA_BUCKET?.trim() || "";
  const quarantineBucket =
    env.COMMERCE_MEDIA_QUARANTINE_BUCKET?.trim() || env.R2_BUCKET?.trim() || "";
  if (!publicBucket || !quarantineBucket || publicBucket === quarantineBucket) {
    throw new Error(
      "COMMERCE_PUBLIC_MEDIA_BUCKET and a distinct private quarantine bucket (R2_BUCKET or COMMERCE_MEDIA_QUARANTINE_BUCKET) are required.",
    );
  }
  return {
    publicBucket,
    quarantineBucket,
    quarantineSharedWithEvidence: quarantineBucket === (env.R2_BUCKET?.trim() || quarantineBucket),
  };
}

function adapterFor(client: Client): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ) {
      const result = await client.query(sql, params ? [...params] : undefined);
      return { rows: result.rows as Row[], rowCount: result.rowCount };
    },
  };
}

export async function runMediaRemediationCli(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
): Promise<number> {
  try {
    const options = parseMediaRemediationArgs(argv);
    const { publicBucket, quarantineBucket, quarantineSharedWithEvidence } =
      mediaBucketConfiguration(env);
    const databaseUrl = env.DATABASE_ADMIN_URL?.trim();
    if (!databaseUrl) {
      throw new Error(
        "DATABASE_ADMIN_URL is required for owner-controlled legacy media remediation.",
      );
    }
    if (options.mode === "apply") {
      if (env.HOSTED_EXECUTION_APPROVED !== "1") {
        throw new Error("--apply requires HOSTED_EXECUTION_APPROVED=1 after owner review.");
      }
      const confirmation = options.confirmPublicBucket ?? env.REMEDIATION_CONFIRM_PUBLIC_BUCKET;
      if (confirmation !== publicBucket) {
        throw new Error("--confirm-public-bucket must exactly match COMMERCE_PUBLIC_MEDIA_BUCKET.");
      }
      if (!env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim()) {
        throw new Error(
          "COMMERCE_PUBLIC_MEDIA_BASE_URL is required in apply mode to verify anonymous access.",
        );
      }
    }
    let storage: CommerceMediaStorage | undefined;
    if (options.mode === "apply" || options.mode === "orphan_inventory") {
      const configured = createR2MediaStorageFromEnv(env);
      if ("ok" in configured) {
        throw new Error(
          options.mode === "apply"
            ? "R2 media storage is not configured for apply mode."
            : "R2 media storage is not configured for orphan inventory.",
        );
      }
      storage = configured;
    }
    const publicBaseUrl = env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim().replace(/\/+$/, "");
    const verifyAnonymousAccess: VerifyAnonymousAccess | undefined = publicBaseUrl
      ? async (tenantId, publicPath) => {
          const url = `${publicBaseUrl}/${tenantId}/${publicPath.replace(/^\/+/, "")}`;
          try {
            const response = await fetch(url, {
              method: "GET",
              cache: "no-store",
              redirect: "manual",
              signal: AbortSignal.timeout(10_000),
            });
            await response.body?.cancel().catch(() => undefined);
            return {
              status: response.status,
              accessible: response.status >= 200 && response.status < 400,
            };
          } catch {
            return { status: null, accessible: null, error: "anonymous_check_failed" };
          }
        }
      : undefined;
    const client = new Client({
      connectionString: databaseUrl,
      ssl: env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? { rejectUnauthorized: false } : undefined,
    });
    await client.connect();
    let report: LegacyRemediationReport | Awaited<ReturnType<typeof inventoryMediaBucketOrphans>>;
    try {
      const db = adapterFor(client);
      if (options.mode === "orphan_inventory") {
        if (!storage) throw new Error("R2 media storage is required for orphan inventory.");
        report = await inventoryMediaBucketOrphans({
          client: db,
          storage,
          publicBucket,
          quarantineBucket,
          quarantineSharedWithEvidence,
          maxObjectsPerBucket: options.limit,
        });
      } else {
        report = await remediateLegacyPublicMedia({
          client: db,
          mode: options.mode,
          publicBucket,
          quarantineBucket,
          storage,
          verifyAnonymousAccess:
            verifyAnonymousAccess ??
            (options.mode === "apply"
              ? async () => ({ status: null, accessible: null, error: "verification_missing" })
              : undefined),
          limit: options.limit,
        });
      }
    } finally {
      await client.end().catch(() => undefined);
    }
    const serialized = JSON.stringify(report, null, 2);
    if (options.reportPath) writeFileSync(options.reportPath, `${serialized}\n`, "utf8");
    console.log(serialized);
    if (report.mode === "orphan_inventory_dry_run") return 0;
    return report.counts.failed > 0 || report.counts.verificationFailed > 0 ? 1 : 0;
  } catch (error) {
    console.error(
      JSON.stringify({
        ok: false,
        event: "storefront_legacy_media_remediation_failed",
        message: error instanceof Error ? error.message : String(error),
      }),
    );
    return 2;
  }
}
