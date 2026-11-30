import { z } from "zod";

export const bookingManagementStatusSchema = z.enum([
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
]);

export const updateBookingStatusSchema = z.object({
  status: bookingManagementStatusSchema,
});

export const reviewRequestSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().default(""),
});

export const staffRoleSchema = z.enum(["ADMIN", "FLEET_MANAGER", "BOOKING_AGENT"]);

export const addStaffRequestSchema = z.object({
  email: z.string().trim().email().max(254),
  role: staffRoleSchema,
});

export const updateStaffRequestSchema = z.object({ role: staffRoleSchema });

export const dashboardOverviewSchema = z.object({
  bookingCount: z.number().int(),
  fleetCount: z.number().int(),
  activeRentalCount: z.number().int(),
  upcomingPickupCount: z.number().int(),
  demoRevenue: z.array(z.object({ currency: z.string(), amountMinor: z.number().int() })),
  currency: z.string(),
});

export const organizationBookingListSchema = z.object({
  bookings: z.array(z.object({
    id: z.string().uuid(),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
    status: z.enum(["PENDING_PAYMENT", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"]),
    totalMinor: z.number().int(),
    currency: z.string(),
    customer: z.object({ id: z.string().uuid(), name: z.string(), email: z.string().email() }),
    vehicle: z.object({ id: z.string().uuid(), make: z.string(), model: z.string(), year: z.number().int() }),
    payments: z.array(z.object({ status: z.string() })),
  })),
  total: z.number().int(),
});

export const organizationCustomersSchema = z.object({
  customers: z.array(z.object({
    id: z.string().uuid(),
    name: z.string(),
    email: z.string().email(),
    bookingCount: z.number().int(),
    lastBookingAt: z.string().datetime().nullable(),
  })),
});

export const organizationMembersSchema = z.object({
  members: z.array(z.object({
    id: z.string().uuid(),
    role: z.enum(["OWNER", "ADMIN", "FLEET_MANAGER", "BOOKING_AGENT"]),
    createdAt: z.string().datetime(),
    user: z.object({ id: z.string().uuid(), name: z.string(), email: z.string().email() }),
  })),
});

export const customerBookingResponseSchema = z.object({
  booking: z.object({
    id: z.string().uuid(),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
    billableDays: z.number().int(),
    dailyRateMinor: z.number().int(),
    subtotalMinor: z.number().int(),
    discountMinor: z.number().int(),
    taxMinor: z.number().int(),
    totalMinor: z.number().int(),
    currency: z.string(),
    status: z.string(),
    holdExpiresAt: z.string().datetime().nullable(),
    createdAt: z.string().datetime(),
    vehicle: z.object({ id: z.string().uuid(), make: z.string(), model: z.string(), year: z.number().int() }),
    organization: z.object({ name: z.string(), slug: z.string() }),
    payments: z.array(z.object({ amountMinor: z.number().int(), currency: z.string(), status: z.string(), createdAt: z.string().datetime() })),
    review: z.object({ id: z.string().uuid(), rating: z.number().int(), comment: z.string(), createdAt: z.string().datetime() }).nullable(),
  }),
});
