import { Router } from "express";
import { z } from "zod";
import { updateBookingStatusSchema } from "../../../shared/phase5.js";
import type { BookingStatus } from "../../../generated/prisma/enums.js";
import { requireOrganizationPermission } from "../../auth/organization-access.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import {
  getDashboardOverview,
  listOrganizationBookings,
  listOrganizationCustomers,
  updateOrganizationBookingStatus,
} from "./dashboard.service.js";

export const organizationDashboardRouter = Router({ mergeParams: true });
const uuidSchema = z.string().uuid();
const statuses = ["PENDING_PAYMENT", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "EXPIRED"] as const;

function organizationId(request: { params: Record<string, unknown> }) {
  const result = uuidSchema.safeParse(request.params.organizationId);
  if (!result.success) throw new AppError(400, "INVALID_ORGANIZATION", "Organization ID is invalid.");
  return result.data;
}

organizationDashboardRouter.get("/dashboard/overview", requireAuth, requireOrganizationPermission("view"), async (request, response) => {
  response.json({ overview: await getDashboardOverview(organizationId(request)) });
});

organizationDashboardRouter.get("/bookings", requireAuth, requireOrganizationPermission("manageBookings"), async (request, response) => {
  const parsedStatus = request.query.status === undefined
    ? undefined
    : z.enum(statuses).safeParse(request.query.status);
  if (parsedStatus && !parsedStatus.success) throw new AppError(400, "INVALID_REQUEST", "Booking status filter is invalid.");
  const result = await listOrganizationBookings(organizationId(request), parsedStatus?.success ? parsedStatus.data as BookingStatus : undefined);
  response.json(result);
});

organizationDashboardRouter.patch("/bookings/:bookingId/status", requireAuth, requireSameOrigin, requireOrganizationPermission("manageBookings"), async (request, response) => {
  const id = uuidSchema.safeParse(request.params.bookingId);
  const body = updateBookingStatusSchema.safeParse(request.body);
  if (!id.success || !body.success) throw new AppError(400, "INVALID_REQUEST", "Booking status update is invalid.");
  const booking = await updateOrganizationBookingStatus(organizationId(request), id.data, body.data.status);
  response.json({ booking });
});

organizationDashboardRouter.get("/customers", requireAuth, requireOrganizationPermission("manageBookings"), async (request, response) => {
  response.json({ customers: await listOrganizationCustomers(organizationId(request)) });
});
