import { Router } from "express";
import { z } from "zod";
import { vehicleListQuerySchema } from "../../../shared/vehicles.js";
import { AppError } from "../../errors/app-error.js";
import {
  getPublicOrganization,
  getPublicVehicle,
  listPublicOrganizationVehicles,
  listPublicOrganizations,
  listPublicVehicles,
} from "../vehicles/vehicle.service.js";

export const storefrontRouter = Router();

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(63);
const uuidSchema = z.string().uuid();

function parseSlug(value: unknown): string {
  const parsed = slugSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_REQUEST", "Rental company slug is invalid.");
  }
  return parsed.data;
}

function parseVehicleId(value: unknown): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_REQUEST", "Vehicle ID is invalid.");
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

storefrontRouter.get("/organizations", async (_request, response) => {
  response.json(await listPublicOrganizations());
});

storefrontRouter.get("/organizations/:slug", async (request, response) => {
  response.json(await getPublicOrganization(parseSlug(request.params.slug)));
});

storefrontRouter.get(
  "/organizations/:slug/vehicles",
  async (request, response) => {
    response.json(
      await listPublicOrganizationVehicles(
        parseSlug(request.params.slug),
        parseListQuery(request.query),
      ),
    );
  },
);

storefrontRouter.get("/vehicles", async (request, response) => {
  response.json(await listPublicVehicles(parseListQuery(request.query)));
});

storefrontRouter.get("/vehicles/:vehicleId", async (request, response) => {
  response.json(await getPublicVehicle(parseVehicleId(request.params.vehicleId)));
});
