import { z } from "zod";
import { financeJournalLineSchema } from "./business-control-food";

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const name = z.string().trim().min(1).max(200);
const scope = { scopeType: nodeType, scopeId: uuid };
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const guestCount = z.coerce.number().int().positive().max(99);
const amount = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,4})?$/)
  .max(21);
const positiveAmount = amount.refine((v) => Number(v) > 0);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/)
  .toUpperCase();

export const hospRoomCategorySchema = z.object({ name, ...scope }).strict();
export const hospRoomSchema = z
  .object({
    categoryId: uuid,
    roomNumber: z.string().trim().min(1).max(50),
    occupancy: z.coerce.number().int().positive().max(99),
    ...scope,
  })
  .strict();
export const hospGuestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(200),
    ...scope,
  })
  .strict();
export const hospReservationSchema = z
  .object({
    guestId: uuid,
    roomId: uuid,
    arrivesOn: isoDate,
    departsOn: isoDate,
    guestCount,
    quotedAmount: positiveAmount,
    currencyCode: currency,
    sourceLabel: name,
    ...scope,
  })
  .strict()
  .refine((v) => v.departsOn > v.arrivesOn, { message: "departsOn must be after arrivesOn" });
export const hospReservationCancellationSchema = z
  .object({ reservationId: uuid, reason: name, ...scope })
  .strict();
export const hospStaySchema = z.object({ reservationId: uuid, ...scope }).strict();
export const hospDepartureSchema = z.object({ stayId: uuid, ...scope }).strict();
export const hospHousekeepingSchema = z
  .object({
    roomId: uuid,
    kind: z.enum(["dirty", "in_progress", "inspected"]),
    ...scope,
  })
  .strict();
export const hospGuestRequestSchema = z
  .object({
    guestId: uuid,
    reservationId: uuid.optional(),
    kind: z.enum(["request", "complaint"]),
    description: name,
    ...scope,
  })
  .strict();
export const hospSettlementSchema = z
  .object({
    departureId: uuid,
    currencyCode: currency,
    lines: z.array(financeJournalLineSchema).min(2),
  })
  .strict();