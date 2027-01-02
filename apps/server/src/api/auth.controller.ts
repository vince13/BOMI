import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

interface CurrentActorRow extends Record<string, unknown> {
  id: string;
}

@ApiTags("auth")
@ApiBearerAuth()
@Controller("api/v1")
@UseGuards(AuthGuard)
export class AuthController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("auth/session")
  @ApiOkResponse({ description: "The verified actor and explicitly authorised tenant." })
  async session(@Req() request: RequestLike): Promise<{
    userAccountId: string;
    tenantId: string;
    tenantStatus: "active" | "suspended";
    canRecoverSuspendedTenant: boolean;
    tenantLegalName: string;
    operatingBusinessId: string | null;
    displayName: string | null;
    displayTimeZone: string;
    displayTimeZoneLabel: string;
  }> {
    return this.runner.withSession(
      request,
      async ({ authority, client, tenantStatus }) => {
        const userAccountId = await currentUserAccountId(client);
        const operating = await client.query<{ operating_business_id: string | null }>(
          `SELECT NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '')::uuid AS operating_business_id`,
        );
        let displayTimeZone = "Africa/Lagos";
        let displayTimeZoneLabel = "Nigeria";
        let tenantLegalName = "";
        try {
          const tenantRow = await client.query<{
            display_time_zone: string;
            display_time_zone_label: string;
            legal_name: string;
          }>(
            `SELECT display_time_zone, display_time_zone_label, legal_name
               FROM tenants
              WHERE id = bomi.current_tenant_id()`,
          );
          if (tenantRow.rows[0]) {
            displayTimeZone = tenantRow.rows[0].display_time_zone;
            displayTimeZoneLabel = tenantRow.rows[0].display_time_zone_label;
            tenantLegalName = tenantRow.rows[0].legal_name;
          }
        } catch {
          /* Pre-0051 tenants table without display columns — defaults above. */
          try {
            const nameRow = await client.query<{ legal_name: string }>(
              "SELECT legal_name FROM tenants WHERE id = bomi.current_tenant_id()",
            );
            tenantLegalName = nameRow.rows[0]?.legal_name ?? "";
          } catch {
            tenantLegalName = "";
          }
        }
        let canRecoverSuspendedTenant = false;
        if (tenantStatus === "suspended") {
          try {
            const recovery = await client.query<{ allowed: boolean }>(
              "SELECT bomi.current_actor_may_manage_lifecycle() AS allowed",
            );
            canRecoverSuspendedTenant = recovery.rows[0]?.allowed === true;
          } catch {
            canRecoverSuspendedTenant = false;
          }
        }
        let displayName: string | null = null;
        if (tenantStatus === "active") {
          try {
            const profile = await client.query<{ display_name: string | null }>(
              `SELECT NULLIF(btrim(member.legal_name), '') AS display_name
                 FROM workforce_members AS member
                WHERE member.tenant_id = bomi.current_tenant_id()
                  AND member.user_account_id = $1::uuid
                  AND member.status = 'active'
                ORDER BY member.created_at
                LIMIT 1`,
              [userAccountId],
            );
            displayName = profile.rows[0]?.display_name ?? null;
          } catch {
            displayName = null;
          }
        }
        return {
          userAccountId,
          tenantId: authority.tenantId,
          tenantStatus,
          canRecoverSuspendedTenant,
          tenantLegalName,
          operatingBusinessId:
            tenantStatus === "active"
              ? (operating.rows[0]?.operating_business_id ?? null)
              : null,
          displayName,
          displayTimeZone,
          displayTimeZoneLabel,
        };
      },
      { allowSuspendedTenant: true },
    );
  }

  @Get("auth/operating-contexts")
  @ApiOkResponse({
    description:
      "Businesses the actor may operate, across all active tenant memberships, without selecting a tenant.",
  })
  async operatingContexts(@Req() request: RequestLike) {
    return this.runner.listOperatingContexts(request);
  }

  @Get("tenants")
  @ApiOkResponse({
    description: "Active memberships for the verified actor; no tenant is selected.",
  })
  async tenants(
    @Req() request: RequestLike,
  ): Promise<readonly { tenantId: string; legalName: string }[]> {
    return this.runner.listTenants(request);
  }
}

async function currentUserAccountId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<CurrentActorRow>("SELECT bomi.current_user_account_id() AS id");
  return result.rows[0]?.id ?? "";
}
