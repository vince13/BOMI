import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { operatingBusinessGrantAuditFilterSql } from "../modules/organisation/application/operating-hierarchy-list-filter";
import { requirePermission } from "../modules/organisation/application/require-permission";

@ApiTags("audit")
@ApiBearerAuth()
@Controller("api/v1/audit")
@UseGuards(AuthGuard)
export class AuditController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("events")
  async listEvents(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client, authority }) => {
      await requirePermission(client, {
        table: "evidence_permission_grants",
        permissionCode: "audit.read",
        scopeType: "tenant",
        scopeId: null,
      });
      const grantScopeFilter = await operatingBusinessGrantAuditFilterSql(client);
      return (
        await client.query(
          `SELECT * FROM audit_events
            WHERE tenant_id = $1::uuid${grantScopeFilter}
            ORDER BY occurred_at, id`,
          [authority.tenantId],
        )
      ).rows;
    });
  }
}
