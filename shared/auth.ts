import { z } from "zod";

export const accountTypeSchema = z.enum(["CUSTOMER", "RENTAL_BUSINESS"]);

export const registerRequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  accountType: accountTypeSchema.default("CUSTOMER"),
});

export const loginRequestSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const createOrganizationRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const publicUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  emailVerifiedAt: z.string().datetime().nullable(),
  accountType: accountTypeSchema,
});

export const organizationMembershipSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  role: z.enum(["OWNER", "ADMIN", "FLEET_MANAGER", "BOOKING_AGENT"]),
});

export const authMeResponseSchema = z.object({
  user: publicUserSchema,
  memberships: z.array(organizationMembershipSchema),
});

export const authProvidersResponseSchema = z.object({
  google: z.boolean(),
});

export const createOrganizationResponseSchema = z.object({
  organization: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    role: z.literal("OWNER"),
  }),
});

export const organizationResponseSchema = z.object({
  organization: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    role: z.enum(["OWNER", "ADMIN", "FLEET_MANAGER", "BOOKING_AGENT"]),
  }),
});

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export type AuthMeResponse = z.infer<typeof authMeResponseSchema>;
export type AccountType = z.infer<typeof accountTypeSchema>;
