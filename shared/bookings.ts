import { z } from "zod";

export const bookingDatesSchema = z.object({
  vehicleId: z.string().uuid(),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
});

export const quoteResponseSchema = z.object({
  vehicleId: z.string().uuid(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  billableDays: z.number().int().positive(),
  dailyRateMinor: z.number().int().positive(),
  subtotalMinor: z.number().int().nonnegative(),
  discountMinor: z.number().int().nonnegative(),
  taxMinor: z.number().int().nonnegative(),
  totalMinor: z.number().int().nonnegative(),
  currency: z.string().length(3),
  available: z.boolean().optional(),
});

export const maintenanceBlockRequestSchema = z.object({
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(500).optional(),
});

export type BookingDates = z.infer<typeof bookingDatesSchema>;
