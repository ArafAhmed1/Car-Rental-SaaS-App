import { Router } from "express";
import { z } from "zod";
import { bookingDatesSchema, maintenanceBlockRequestSchema } from "../../../shared/bookings.js";
import { requireOrganizationPermission } from "../../auth/organization-access.js";
import { AppError } from "../../errors/app-error.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import { checkVehicleAvailability, createMaintenanceBlock } from "../bookings/booking.service.js";

export const availabilityRouter = Router();
export const organizationMaintenanceRouter = Router({ mergeParams: true });

const uuid = z.string().uuid();

availabilityRouter.get("/vehicles/:vehicleId/availability", async (request, response) => {
  const id = uuid.safeParse(request.params.vehicleId);
  const query = bookingDatesSchema.safeParse({ vehicleId: request.params.vehicleId, ...request.query });
  if (!id.success || !query.success) throw new AppError(400, "INVALID_REQUEST", "Vehicle and rental dates are invalid.");
  response.json({ availability: await checkVehicleAvailability(query.data) });
});

organizationMaintenanceRouter.post(
  "/:vehicleId/maintenance-blocks",
  requireAuth,
  requireSameOrigin,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const organizationId = request.params.organizationId;
    const vehicleId = uuid.safeParse(request.params.vehicleId);
    const body = maintenanceBlockRequestSchema.safeParse(request.body);
    if (typeof organizationId !== "string" || !vehicleId.success || !body.success) throw new AppError(400, "INVALID_REQUEST", "Maintenance block details are invalid.");
    const block = await createMaintenanceBlock(organizationId, vehicleId.data, body.data);
    response.status(201).json({ maintenanceBlock: block });
  },
);
