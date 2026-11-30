import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("fleetflow-api"),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const databaseHealthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("fleetflow-database"),
});

export type DatabaseHealthResponse = z.infer<
  typeof databaseHealthResponseSchema
>;
