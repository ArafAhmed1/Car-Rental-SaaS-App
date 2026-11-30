import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkDatabaseConnection } from "./db/client.js";
import { app } from "./app.js";

vi.mock("./db/client.js", () => ({
  checkDatabaseConnection: vi.fn(),
}));

describe("GET /api/v1/health", () => {
  it("returns the typed service health response", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "fleetflow-api",
    });
  });
});

describe("GET /api/v1/health/database", () => {
  beforeEach(() => {
    vi.mocked(checkDatabaseConnection).mockReset();
  });

  it("reports a healthy database connection", async () => {
    vi.mocked(checkDatabaseConnection).mockResolvedValue(undefined);

    const response = await request(app).get("/api/v1/health/database");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "fleetflow-database",
    });
  });

  it("reports database failures without exposing internal details", async () => {
    vi.mocked(checkDatabaseConnection).mockRejectedValue(
      new Error("connection details"),
    );
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app).get("/api/v1/health/database");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database is unavailable.",
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("connection details");
    expect(errorLog).toHaveBeenCalledOnce();
    errorLog.mockRestore();
  });
});

describe("unknown routes", () => {
  it("returns a consistent error for unknown routes", async () => {
    const response = await request(app).get("/api/v1/missing");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: "Route not found.",
      },
    });
  });
});
