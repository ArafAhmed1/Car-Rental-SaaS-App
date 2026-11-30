import { describe, expect, it } from "vitest";
import { roleCan } from "./permissions.js";

describe("organization permissions", () => {
  it("allows all members to view an organization", () => {
    expect(roleCan("OWNER", "view")).toBe(true);
    expect(roleCan("ADMIN", "view")).toBe(true);
    expect(roleCan("FLEET_MANAGER", "view")).toBe(true);
    expect(roleCan("BOOKING_AGENT", "view")).toBe(true);
  });

  it("keeps settings and staff access limited to owners and admins", () => {
    expect(roleCan("OWNER", "manageSettings")).toBe(true);
    expect(roleCan("ADMIN", "manageSettings")).toBe(false);
    expect(roleCan("FLEET_MANAGER", "manageStaff")).toBe(false);
    expect(roleCan("BOOKING_AGENT", "manageStaff")).toBe(false);
  });

  it("separates fleet permissions from booking permissions", () => {
    expect(roleCan("FLEET_MANAGER", "manageVehicles")).toBe(true);
    expect(roleCan("FLEET_MANAGER", "manageBookings")).toBe(false);
    expect(roleCan("BOOKING_AGENT", "manageBookings")).toBe(true);
    expect(roleCan("BOOKING_AGENT", "manageVehicles")).toBe(false);
  });
});
