import { randomUUID } from "node:crypto";
import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  hospDepartureSchema,
  hospGuestRequestSchema,
  hospGuestSchema,
  hospHousekeepingSchema,
  hospReservationCancellationSchema,
  hospReservationSchema,
  hospRoomCategorySchema,
  hospRoomSchema,
  hospSettlementSchema,
  hospStaySchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { requirePermission } from "../modules/organisation/application/require-permission";
import { settleHospitalityStay } from "../modules/hospitality/application/settle-hospitality-stay";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

@ApiTags("hospitality")
@ApiBearerAuth()
@Controller("api/v1/hospitality")
@UseGuards(AuthGuard)
export class HospitalityController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Post("room-categories")
  @HttpCode(201)
  async createRoomCategory(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospRoomCategorySchema)) body: z.infer<typeof hospRoomCategorySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.manage_rooms",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_room_categories (tenant_id, name, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.name, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("rooms")
  @HttpCode(201)
  async createRoom(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospRoomSchema)) body: z.infer<typeof hospRoomSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.manage_rooms",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_rooms (tenant_id, category_id, room_number, occupancy, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5::uuid, bomi.current_user_account_id())`,
        [body.categoryId, body.roomNumber, body.occupancy, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("guests")
  @HttpCode(201)
  async createGuest(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospGuestSchema)) body: z.infer<typeof hospGuestSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_guest",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_guests (tenant_id, display_name, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.displayName, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("reservations")
  @HttpCode(201)
  async createReservation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospReservationSchema)) body: z.infer<typeof hospReservationSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_reservation",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_reservations (tenant_id, guest_id, room_id, arrives_on, departs_on, guest_count, quoted_amount, currency_code, source_label, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::date, $4::date, $5, $6::numeric, $7, $8, $9, $10::uuid, bomi.current_user_account_id())`,
        [
          body.guestId,
          body.roomId,
          body.arrivesOn,
          body.departsOn,
          body.guestCount,
          body.quotedAmount,
          body.currencyCode,
          body.sourceLabel,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("reservation-cancellations")
  @HttpCode(201)
  async cancelReservation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospReservationCancellationSchema))
    body: z.infer<typeof hospReservationCancellationSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_reservation",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_reservation_cancellations (tenant_id, reservation_id, reason, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.reservationId, body.reason, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("stays")
  @HttpCode(201)
  async checkIn(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospStaySchema)) body: z.infer<typeof hospStaySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_stay",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_stays (tenant_id, reservation_id, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.reservationId, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("departures")
  @HttpCode(201)
  async checkOut(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospDepartureSchema)) body: z.infer<typeof hospDepartureSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_stay",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_departures (tenant_id, stay_id, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, bomi.current_user_account_id())`,
        [body.stayId, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("housekeeping")
  @HttpCode(201)
  async recordHousekeeping(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospHousekeepingSchema)) body: z.infer<typeof hospHousekeepingSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_housekeeping",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_housekeeping (tenant_id, room_id, kind, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, bomi.current_user_account_id())`,
        [body.roomId, body.kind, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("guest-requests")
  @HttpCode(201)
  async recordGuestRequest(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospGuestRequestSchema)) body: z.infer<typeof hospGuestRequestSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "hospitality_permission_grants",
        permissionCode: "hospitality.record_guest",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO hospitality_guest_requests (tenant_id, guest_id, reservation_id, kind, description, scope_type, scope_id, owner_user_account_id) VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6::uuid, bomi.current_user_account_id())`,
        [
          body.guestId,
          body.reservationId ?? null,
          body.kind,
          body.description,
          body.scopeType,
          body.scopeId,
        ],
      );
    });
  }

  @Post("settlements")
  @HttpCode(201)
  async settleStay(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(hospSettlementSchema)) body: z.infer<typeof hospSettlementSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await settleHospitalityStay(client, {
        departureId: body.departureId,
        currencyCode: body.currencyCode,
        lines: body.lines,
      });
      if (!result.ok) throw hospRefusal(result.reason);
      return result;
    });
  }
}

function hospRefusal(reason: string): ApiException {
  const permission = reason === "hospitality_access_not_granted";
  return new ApiException(
    permission ? 403 : 400,
    reason,
    permission
      ? "Hospitality operation refused."
      : "Settlement does not match the reservation quote or currency.",
  );
}

async function insert(
  client: SessionQueryClient,
  sql: string,
  params: readonly unknown[],
): Promise<{ ok: true; id: string }> {
  const id = randomUUID();
  const withId = sql
    .replace(/\)\s+VALUES\s*\(/i, ", id) VALUES (")
    .replace(/\)\s*$/, `, $${params.length + 1}::uuid)`);
  await client.query(withId, [...params, id]);
  return { ok: true, id };
}