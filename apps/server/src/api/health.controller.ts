import { Controller, Get } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { HealthResponse } from "@bomi/contracts";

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
}
