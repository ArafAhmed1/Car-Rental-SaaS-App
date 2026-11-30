import { describe, expect, it } from "vitest";
import {
  createVehicleRequestSchema,
  updateVehicleRequestSchema,
  vehicleListQuerySchema,
} from "../../../shared/vehicles.js";

const validVehicle = {
  make: "Toyota",
  model: "Corolla",
  year: 2024,
  category: "SEDAN",
  seats: 5,
  transmission: "AUTOMATIC",
  fuelType: "HYBRID",
  dailyRateMinor: 350_000,
  pickupLocation: "Dhanmondi, Dhaka",
};

describe("vehicle request validation", () => {
  it("uses safe defaults and ignores client-supplied tenant identifiers", () => {
    const parsed = createVehicleRequestSchema.parse({
      ...validVehicle,
      organizationId: "00000000-0000-4000-8000-000000000001",
    });

    expect(parsed.status).toBe("DRAFT");
    expect(parsed.currency).toBe("BDT");
    expect(parsed.images).toEqual([]);
    expect(parsed).not.toHaveProperty("organizationId");
  });

  it("rejects non-HTTP image URLs and empty updates", () => {
    expect(
      createVehicleRequestSchema.safeParse({
        ...validVehicle,
        images: [{ imageUrl: "javascript:alert(1)" }],
      }).success,
    ).toBe(false);
    expect(updateVehicleRequestSchema.safeParse({}).success).toBe(false);
  });

  it("rejects reversed price ranges and caps page sizes", () => {
    expect(
      vehicleListQuerySchema.safeParse({
        minDailyRateMinor: "400000",
        maxDailyRateMinor: "300000",
      }).success,
    ).toBe(false);
    expect(
      vehicleListQuerySchema.safeParse({ pageSize: "49" }).success,
    ).toBe(false);
  });
});
