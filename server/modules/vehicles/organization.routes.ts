import { Router } from "express";
import { z } from "zod";
import {
  createVehicleRequestSchema,
  updateVehicleRequestSchema,
  vehicleListQuerySchema,
} from "../../../shared/vehicles.js";
import { requireOrganizationPermission } from "../../auth/organization-access.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { AppError } from "../../errors/app-error.js";
import { requireSameOrigin } from "../../security/origin.js";
import {
  archiveOrganizationVehicle,
  createOrganizationVehicle,
  getOrganizationVehicle,
  listOrganizationVehicles,
  unarchiveOrganizationVehicle,
  updateOrganizationVehicle,
} from "./vehicle.service.js";

export const organizationVehiclesRouter = Router({ mergeParams: true });

const uuidSchema = z.string().uuid();

function uuidParam(value: unknown, label: string): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_REQUEST", `${label} is invalid.`);
  }
  return parsed.data;
}

function parseListQuery(input: unknown) {
  const parsed = vehicleListQuerySchema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_REQUEST", "Vehicle filters are invalid.");
  }
  return parsed.data;
}

function parseBody<T>(
  schema: { safeParse: (input: unknown) => { success: boolean; data?: T } },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success || parsed.data === undefined) {
    throw new AppError(400, "INVALID_REQUEST", "Vehicle details are invalid.");
  }
  return parsed.data;
}

function organizationIdFrom(request: { params: Record<string, unknown> }) {
  return uuidParam(request.params.organizationId, "Organization ID");
}

organizationVehiclesRouter.get(
  "/",
  requireAuth,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const result = await listOrganizationVehicles(
      organizationIdFrom(request),
      parseListQuery(request.query),
    );
    response.json(result);
  },
);

organizationVehiclesRouter.post(
  "/",
  requireAuth,
  requireSameOrigin,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const vehicle = await createOrganizationVehicle(
      organizationIdFrom(request),
      parseBody(createVehicleRequestSchema, request.body),
    );
    response.status(201).json({ vehicle });
  },
);

organizationVehiclesRouter.get(
  "/:vehicleId",
  requireAuth,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const vehicle = await getOrganizationVehicle(
      organizationIdFrom(request),
      uuidParam(request.params.vehicleId, "Vehicle ID"),
    );
    response.json({ vehicle });
  },
);

organizationVehiclesRouter.patch(
  "/:vehicleId",
  requireAuth,
  requireSameOrigin,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const vehicle = await updateOrganizationVehicle(
      organizationIdFrom(request),
      uuidParam(request.params.vehicleId, "Vehicle ID"),
      parseBody(updateVehicleRequestSchema, request.body),
    );
    response.json({ vehicle });
  },
);

organizationVehiclesRouter.post(
  "/:vehicleId/archive",
  requireAuth,
  requireSameOrigin,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const vehicle = await archiveOrganizationVehicle(
      organizationIdFrom(request),
      uuidParam(request.params.vehicleId, "Vehicle ID"),
    );
    response.json({ vehicle });
  },
);

organizationVehiclesRouter.post(
  "/:vehicleId/unarchive",
  requireAuth,
  requireSameOrigin,
  requireOrganizationPermission("manageVehicles"),
  async (request, response) => {
    const vehicle = await unarchiveOrganizationVehicle(
      organizationIdFrom(request),
      uuidParam(request.params.vehicleId, "Vehicle ID"),
    );
    response.json({ vehicle });
  },
);
