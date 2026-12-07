import { z } from "zod";

export const vehicleCategorySchema = z.enum([
  "COMPACT",
  "SEDAN",
  "SUV",
  "HATCHBACK",
  "VAN",
  "LUXURY",
]);

export const vehicleTransmissionSchema = z.enum(["AUTOMATIC", "MANUAL"]);

export const vehicleFuelTypeSchema = z.enum([
  "PETROL",
  "DIESEL",
  "HYBRID",
  "ELECTRIC",
  "CNG",
]);

export const vehicleStatusSchema = z.enum([
  "DRAFT",
  "AVAILABLE",
  "UNAVAILABLE",
  "ARCHIVED",
]);

export const vehicleFeaturesSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(20);

const vehicleImageUrlSchema = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }, "Image URL must use HTTP or HTTPS.");

export const vehicleImageInputSchema = z.object({
  imageUrl: vehicleImageUrlSchema,
  altText: z.string().trim().max(250).nullable().optional(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

const vehicleFieldsSchema = z.object({
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(80),
  year: z.number().int().min(1950).max(new Date().getFullYear() + 2),
  description: z.string().trim().max(2000).nullable().optional(),
  category: vehicleCategorySchema,
  seats: z.number().int().min(1).max(15),
  transmission: vehicleTransmissionSchema,
  fuelType: vehicleFuelTypeSchema,
  dailyRateMinor: z.number().int().positive().max(100_000_000),
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  pickupLocation: z.string().trim().min(2).max(200),
  status: vehicleStatusSchema,
  features: vehicleFeaturesSchema,
  images: z.array(vehicleImageInputSchema).max(10),
});

export const createVehicleRequestSchema = vehicleFieldsSchema.extend({
  currency: vehicleFieldsSchema.shape.currency.default("BDT"),
  status: vehicleStatusSchema.default("DRAFT"),
  features: vehicleFeaturesSchema.default([]),
  images: z.array(vehicleImageInputSchema).max(10).default([]),
});

export const updateVehicleRequestSchema = vehicleFieldsSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one vehicle field must be provided.",
  });

export const vehicleListQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    category: vehicleCategorySchema.optional(),
    status: vehicleStatusSchema.optional(),
    transmission: vehicleTransmissionSchema.optional(),
    seats: z.coerce.number().int().min(1).max(15).optional(),
    location: z.string().trim().max(100).optional(),
    minDailyRateMinor: z.coerce.number().int().min(0).optional(),
    maxDailyRateMinor: z.coerce.number().int().min(0).optional(),
    sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(48).default(12),
  })
  .refine(
    (value) =>
      value.minDailyRateMinor === undefined ||
      value.maxDailyRateMinor === undefined ||
      value.minDailyRateMinor <= value.maxDailyRateMinor,
    {
      message: "Minimum daily rate must not exceed the maximum.",
      path: ["minDailyRateMinor"],
    },
  );

export const vehicleImageResponseSchema = z.object({
  id: z.string().uuid(),
  imageUrl: vehicleImageUrlSchema,
  altText: z.string().nullable(),
  sortOrder: z.number().int(),
});

export const vehicleResponseSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  make: z.string(),
  model: z.string(),
  year: z.number().int(),
  description: z.string().nullable(),
  category: vehicleCategorySchema,
  seats: z.number().int(),
  transmission: vehicleTransmissionSchema,
  fuelType: vehicleFuelTypeSchema,
  dailyRateMinor: z.number().int(),
  currency: z.string(),
  pickupLocation: z.string(),
  status: vehicleStatusSchema,
  features: z.array(z.string()),
  images: z.array(vehicleImageResponseSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const vehicleListResponseSchema = z.object({
  vehicles: z.array(vehicleResponseSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const publicOrganizationSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  logoUrl: z.string().url().nullable(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  currency: z.string(),
});

export const publicOrganizationListResponseSchema = z.object({
  organizations: z.array(publicOrganizationSchema.extend({
    vehicleCount: z.number().int(),
    coverImageUrl: vehicleImageUrlSchema.nullable(),
  })),
});

export const publicOrganizationResponseSchema = z.object({
  organization: publicOrganizationSchema,
});

export const publicVehicleListResponseSchema = z.object({
  organization: publicOrganizationSchema,
  vehicles: z.array(vehicleResponseSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const publicVehicleCatalogResponseSchema = z.object({
  vehicles: z.array(z.object({
    organization: publicOrganizationSchema,
    vehicle: vehicleResponseSchema,
  })),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const publicVehicleDetailResponseSchema = z.object({
  organization: publicOrganizationSchema,
  vehicle: vehicleResponseSchema,
});

export type CreateVehicleRequest = z.infer<typeof createVehicleRequestSchema>;
export type UpdateVehicleRequest = z.infer<typeof updateVehicleRequestSchema>;
export type VehicleResponse = z.infer<typeof vehicleResponseSchema>;
