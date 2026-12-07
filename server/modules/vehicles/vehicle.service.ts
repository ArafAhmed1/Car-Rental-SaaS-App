import {
  Prisma,
  type PrismaClient,
} from "../../../generated/prisma/client.js";
import {
  publicOrganizationSchema,
  vehicleFeaturesSchema,
  vehicleListQuerySchema,
  vehicleResponseSchema,
  type CreateVehicleRequest,
  type UpdateVehicleRequest,
  type VehicleResponse,
} from "../../../shared/vehicles.js";
import type { z } from "zod";
import { getPrismaClient } from "../../db/client.js";
import { AppError } from "../../errors/app-error.js";

const vehicleInclude = {
  images: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.VehicleInclude;

type VehicleWithImages = Prisma.VehicleGetPayload<{
  include: typeof vehicleInclude;
}>;
type VehicleListQuery = z.infer<typeof vehicleListQuerySchema>;

const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  logoUrl: true,
  address: true,
  phone: true,
  currency: true,
} satisfies Prisma.OrganizationSelect;

const publicVehicleInclude = {
  ...vehicleInclude,
  organization: { select: organizationSelect },
} satisfies Prisma.VehicleInclude;

type PublicVehicleWithOrganization = Prisma.VehicleGetPayload<{
  include: typeof publicVehicleInclude;
}>;

function toVehicleResponse(vehicle: VehicleWithImages): VehicleResponse {
  const parsedFeatures = vehicleFeaturesSchema.safeParse(vehicle.features);
  if (!parsedFeatures.success) {
    throw new AppError(500, "INVALID_VEHICLE_DATA", "Vehicle data is invalid.");
  }

  return vehicleResponseSchema.parse({
    id: vehicle.id,
    organizationId: vehicle.organizationId,
    make: vehicle.make,
    model: vehicle.model,
    year: vehicle.year,
    description: vehicle.description,
    category: vehicle.category,
    seats: vehicle.seats,
    transmission: vehicle.transmission,
    fuelType: vehicle.fuelType,
    dailyRateMinor: vehicle.dailyRateMinor,
    currency: vehicle.currency,
    pickupLocation: vehicle.pickupLocation,
    status: vehicle.status,
    features: parsedFeatures.data,
    images: vehicle.images.map((image) => ({
      id: image.id,
      imageUrl: image.imageUrl,
      altText: image.altText,
      sortOrder: image.sortOrder,
    })),
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
  });
}

function toPublicOrganization(organization: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  address: string | null;
  phone: string | null;
  currency: string;
}) {
  return publicOrganizationSchema.parse(organization);
}

function vehicleWhereForList(
  query: VehicleListQuery,
  organizationId?: string,
  organizationSlug?: string,
): Prisma.VehicleWhereInput {
  const search = query.search?.trim();
  return {
    ...(organizationId ? { organizationId } : {}),
    ...(organizationSlug ? { organization: { slug: organizationSlug } } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.transmission ? { transmission: query.transmission } : {}),
    ...(query.seats ? { seats: query.seats } : {}),
    ...(query.location
      ? { pickupLocation: { contains: query.location, mode: "insensitive" } }
      : {}),
    ...(query.minDailyRateMinor !== undefined ||
    query.maxDailyRateMinor !== undefined
      ? {
          dailyRateMinor: {
            ...(query.minDailyRateMinor !== undefined
              ? { gte: query.minDailyRateMinor }
              : {}),
            ...(query.maxDailyRateMinor !== undefined
              ? { lte: query.maxDailyRateMinor }
              : {}),
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { make: { contains: search, mode: "insensitive" } },
            { model: { contains: search, mode: "insensitive" } },
            { pickupLocation: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

function vehicleOrderBy(
  sort: VehicleListQuery["sort"],
): Prisma.VehicleOrderByWithRelationInput[] {
  if (sort === "price_asc") {
    return [{ dailyRateMinor: "asc" }, { createdAt: "desc" }];
  }
  if (sort === "price_desc") {
    return [{ dailyRateMinor: "desc" }, { createdAt: "desc" }];
  }
  return [{ createdAt: "desc" }, { id: "asc" }];
}

function pagination(query: VehicleListQuery) {
  return {
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  };
}

function listResponse(
  vehicles: VehicleWithImages[],
  total: number,
  query: VehicleListQuery,
) {
  return {
    vehicles: vehicles.map(toVehicleResponse),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

async function findVehicle(
  db: PrismaClient,
  organizationId: string,
  vehicleId: string,
): Promise<VehicleWithImages> {
  const vehicle = await db.vehicle.findUnique({
    where: { id_organizationId: { id: vehicleId, organizationId } },
    include: vehicleInclude,
  });
  if (!vehicle) {
    throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
  }
  return vehicle;
}

export async function listOrganizationVehicles(
  organizationId: string,
  query: VehicleListQuery,
) {
  const db = getPrismaClient();
  const where = vehicleWhereForList(query, organizationId);
  const [vehicles, total] = await Promise.all([
    db.vehicle.findMany({
      where,
      include: vehicleInclude,
      orderBy: vehicleOrderBy(query.sort),
      ...pagination(query),
    }),
    db.vehicle.count({ where }),
  ]);
  return listResponse(vehicles, total, query);
}

export async function getOrganizationVehicle(
  organizationId: string,
  vehicleId: string,
) {
  return toVehicleResponse(
    await findVehicle(getPrismaClient(), organizationId, vehicleId),
  );
}

export async function createOrganizationVehicle(
  organizationId: string,
  input: CreateVehicleRequest,
) {
  const vehicle = await getPrismaClient().vehicle.create({
    data: {
      make: input.make,
      model: input.model,
      year: input.year,
      description: input.description ?? null,
      category: input.category,
      seats: input.seats,
      transmission: input.transmission,
      fuelType: input.fuelType,
      dailyRateMinor: input.dailyRateMinor,
      currency: input.currency,
      pickupLocation: input.pickupLocation,
      status: input.status,
      features: input.features,
      organization: { connect: { id: organizationId } },
      images: {
        create: input.images.map((image, index) => ({
          imageUrl: image.imageUrl,
          altText: image.altText ?? `${input.make} ${input.model}`,
          sortOrder: image.sortOrder ?? index,
        })),
      },
    },
    include: vehicleInclude,
  });
  return toVehicleResponse(vehicle);
}

export async function updateOrganizationVehicle(
  organizationId: string,
  vehicleId: string,
  input: UpdateVehicleRequest,
) {
  const { images, ...fields } = input;
  try {
    const vehicle = await getPrismaClient().$transaction(async (transaction) => {
      return transaction.vehicle.update({
        where: { id_organizationId: { id: vehicleId, organizationId } },
        data: {
          ...fields,
          ...(images
            ? {
                images: {
                  deleteMany: {},
                  create: images.map((image, index) => ({
                    imageUrl: image.imageUrl,
                    altText: image.altText ?? null,
                    sortOrder: image.sortOrder ?? index,
                  })),
                },
              }
            : {}),
        },
        include: vehicleInclude,
      });
    });
    return toVehicleResponse(vehicle);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
    }
    throw error;
  }
}

async function setVehicleStatus(
  organizationId: string,
  vehicleId: string,
  status: "ARCHIVED" | "UNAVAILABLE",
) {
  const db = getPrismaClient();
  const result = await db.vehicle.updateMany({
    where: { id: vehicleId, organizationId },
    data: { status },
  });
  if (result.count === 0) {
    throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
  }
  return getOrganizationVehicle(organizationId, vehicleId);
}

export async function archiveOrganizationVehicle(
  organizationId: string,
  vehicleId: string,
) {
  return setVehicleStatus(organizationId, vehicleId, "ARCHIVED");
}

export async function unarchiveOrganizationVehicle(
  organizationId: string,
  vehicleId: string,
) {
  return setVehicleStatus(organizationId, vehicleId, "UNAVAILABLE");
}

export async function listPublicOrganizations() {
  const organizations = await getPrismaClient().organization.findMany({
    where: { vehicles: { some: { status: "AVAILABLE" } } },
    select: {
      ...organizationSelect,
      _count: { select: { vehicles: { where: { status: "AVAILABLE" } } } },
      vehicles: {
        where: { status: "AVAILABLE" },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: 1,
        select: {
          images: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            take: 1,
            select: { imageUrl: true },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
  return {
    organizations: organizations.map(({ _count, vehicles, ...organization }) => ({
      ...toPublicOrganization(organization),
      vehicleCount: _count.vehicles,
      coverImageUrl: vehicles[0]?.images[0]?.imageUrl ?? null,
    })),
  };
}

export async function getPublicOrganization(slug: string) {
  const organization = await getPrismaClient().organization.findUnique({
    where: { slug },
    select: organizationSelect,
  });
  if (!organization) {
    throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Rental company not found.");
  }
  return { organization: toPublicOrganization(organization) };
}

export async function listPublicOrganizationVehicles(
  slug: string,
  query: VehicleListQuery,
) {
  const db = getPrismaClient();
  const organization = await db.organization.findUnique({
    where: { slug },
    select: organizationSelect,
  });
  if (!organization) {
    throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Rental company not found.");
  }
  const where = {
    ...vehicleWhereForList(query, undefined, slug),
    status: "AVAILABLE" as const,
  };
  const [vehicles, total] = await Promise.all([
    db.vehicle.findMany({
      where,
      include: vehicleInclude,
      orderBy: vehicleOrderBy(query.sort),
      ...pagination(query),
    }),
    db.vehicle.count({ where }),
  ]);
  return {
    organization: toPublicOrganization(organization),
    ...listResponse(vehicles, total, query),
  };
}

export async function listPublicVehicles(query: VehicleListQuery) {
  const db = getPrismaClient();
  const where = {
    ...vehicleWhereForList(query),
    status: "AVAILABLE" as const,
  };
  const [vehicles, total] = await Promise.all([
    db.vehicle.findMany({
      where,
      include: publicVehicleInclude,
      orderBy: vehicleOrderBy(query.sort),
      ...pagination(query),
    }),
    db.vehicle.count({ where }),
  ]);
  return {
    vehicles: vehicles.map(
      ({ organization, ...vehicle }: PublicVehicleWithOrganization) => ({
        organization: toPublicOrganization(organization),
        vehicle: toVehicleResponse(vehicle),
      }),
    ),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.ceil(total / query.pageSize),
  };
}

export async function getPublicVehicle(vehicleId: string) {
  const vehicle = await getPrismaClient().vehicle.findFirst({
    where: { id: vehicleId, status: "AVAILABLE" },
    include: {
      ...vehicleInclude,
      organization: { select: organizationSelect },
    },
  });
  if (!vehicle) {
    throw new AppError(404, "VEHICLE_NOT_FOUND", "Vehicle not found.");
  }
  return {
    organization: toPublicOrganization(vehicle.organization),
    vehicle: toVehicleResponse(vehicle),
  };
}
