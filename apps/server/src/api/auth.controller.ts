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
  async session(@Req() request: RequestLike): Promise<{ userAccountId: string; tenantId: string }> {
    return this.runner.withSession(request, async ({ authority, client }) => ({
      userAccountId: await currentUserAccountId(client),
      tenantId: authority.tenantId,
    }));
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
