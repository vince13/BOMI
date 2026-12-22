import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  evidenceAnnotationCreateSchema,
  evidenceObjectCreateSchema,
  evidenceUploadIntentSchema,
} from "@bomi/validation";
import { EvidenceR2Service } from "../modules/evidence/application/evidence-r2.service";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import {
  requirePermission,
  type PermissionScopeType,
} from "../modules/organisation/application/require-permission";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";

@ApiTags("evidence")
@ApiBearerAuth()
@Controller("api/v1/evidence")
@UseGuards(AuthGuard)
export class EvidenceController {
  constructor(
    private readonly runner: AuthorisedRequestRunner,
    private readonly evidenceR2: EvidenceR2Service,
  ) {}

  @Get("capabilities")
  capabilities() {
    return this.evidenceR2.storageStatus();
  }

  @Get("objects")
  async listObjects(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, created_by, created_at, scope_type, scope_id FROM evidence_objects ORDER BY created_at, id",
          )
        ).rows,
    );
  }

  @Get("objects/:id")
  async getObject(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await client.query(
        "SELECT id, tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, created_by, created_at, scope_type, scope_id FROM evidence_objects WHERE id = $1::uuid",
        [id],
      );
      if (!result.rows[0])
        throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
      return result.rows[0];
    });
  }

  @Post("upload-intents")
  @HttpCode(201)
  async createUploadIntent(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(evidenceUploadIntentSchema))
    body: z.infer<typeof evidenceUploadIntentSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      this.evidenceR2.createUploadIntent(client, body),
    );
  }

  @Get("objects/:id/download-intent")
  async downloadIntent(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      this.evidenceR2.createDownloadIntent(client, id),
    );
  }

  @Post("objects")
  @HttpCode(201)
  async registerObject(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(evidenceObjectCreateSchema))
    body: z.infer<typeof evidenceObjectCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "evidence_permission_grants",
        permissionCode: "evidence.capture",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await client.query<{ id: string }>(
        `INSERT INTO evidence_objects
          (tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, scope_type, scope_id)
        VALUES (bomi.current_tenant_id(), $1, $2, $3, $4, $5, $6, $7, $8::uuid) RETURNING id`,
        [
          body.storageProvider,
          body.bucket,
          body.objectKey,
          body.checksumSha256 ?? null,
          body.byteSize ?? null,
          body.contentType ?? null,
          body.scopeType,
          body.scopeId,
        ],
      );
      return { ok: true, id: result.rows[0]?.id ?? "" };
    });
  }

  @Get("objects/:id/form-links")
  async listFormLinks(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const exists = await client.query("SELECT 1 FROM evidence_objects WHERE id = $1::uuid", [id]);
      if (!exists.rows[0]) {
        throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
      }
      return (
        await client.query(
          `SELECT link.id,
                  link.kind,
                  link.created_at,
                  instance.id AS instance_id,
                  instance.template_code,
                  instance.status AS form_status
             FROM form_attachments AS link
             JOIN form_instances AS instance
               ON instance.tenant_id = link.tenant_id
              AND instance.id = link.instance_id
            WHERE link.tenant_id = bomi.current_tenant_id()
              AND link.evidence_object_id = $1::uuid
            ORDER BY link.created_at DESC, link.id`,
          [id],
        )
      ).rows;
    });
  }

  @Get("objects/:id/annotations")
  async listAnnotations(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT * FROM evidence_annotations WHERE evidence_object_id = $1::uuid ORDER BY created_at, id",
            [id],
          )
        ).rows,
    );
  }

  @Post("objects/:id/annotations")
  @HttpCode(201)
  async annotate(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(evidenceAnnotationCreateSchema))
    body: z.infer<typeof evidenceAnnotationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const original = await client.query<{ scope_type: PermissionScopeType; scope_id: string }>(
        "SELECT scope_type, scope_id FROM evidence_objects WHERE id = $1::uuid",
        [id],
      );
      const node = original.rows[0];
      if (!node)
        throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
      await requirePermission(client, {
        table: "evidence_permission_grants",
        permissionCode: "evidence.annotate",
        scopeType: node.scope_type,
        scopeId: node.scope_id,
      });
      const result = await client.query<{ id: string }>(
        "INSERT INTO evidence_annotations (tenant_id, evidence_object_id, note) SELECT bomi.current_tenant_id(), $1::uuid, $2 RETURNING id",
        [id, body.note],
      );
      return { ok: true, id: result.rows[0]?.id ?? "" };
    });
  }
}
