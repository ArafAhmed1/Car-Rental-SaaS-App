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

  it("sets API security and request correlation headers", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/i);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(response.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(response.headers["x-powered-by"]).toBeUndefined();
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

describe("authentication API", () => {
  it("reports Google sign-in as optional when it is not configured", async () => {
    const response = await request(app).get("/api/v1/auth/providers");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ google: false });
  });

  it("rejects malformed registration input before database access", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", "http://localhost:5173")
      .send({
        name: "A",
        email: "not-an-email",
        password: "short",
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_REQUEST");
  });

  it("rejects cross-origin cookie-authenticated mutations", async () => {
    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://attacker.example");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("allows local host aliases without rate-limiting rejected origins", async () => {
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const rejected = await request(app)
        .post("/api/v1/auth/login")
        .set("Origin", "https://attacker.example")
        .send({});

      expect(rejected.status).toBe(403);
    }

    const allowed = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://127.0.0.1:5173")
      .send({});

    expect(allowed.status).toBe(400);
    expect(allowed.body.error.code).toBe("INVALID_REQUEST");
  });

  it("does not allow anonymous access to the current-user endpoint", async () => {
    const response = await request(app).get("/api/v1/auth/me");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("requires authentication before creating an organization", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .set("Origin", "http://localhost:5173")
      .send({ name: "Rental Workspace" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("returns an explicit unavailable response when Google OAuth is disabled", async () => {
    const response = await request(app).get("/api/v1/auth/oauth/google");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("OAUTH_UNAVAILABLE");
  });

  it("rejects malformed public vehicle filters and IDs", async () => {
    const invalidFilter = await request(app).get(
      "/api/v1/public/organizations/citydrive/vehicles?category=spaceship",
    );
    expect(invalidFilter.status).toBe(400);
    expect(invalidFilter.body.error.code).toBe("INVALID_REQUEST");

    const invalidCatalogFilter = await request(app).get(
      "/api/v1/public/vehicles?category=spaceship",
    );
    expect(invalidCatalogFilter.status).toBe(400);
    expect(invalidCatalogFilter.body.error.code).toBe("INVALID_REQUEST");

    const invalidId = await request(app).get(
      "/api/v1/public/vehicles/not-a-uuid",
    );
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe("INVALID_REQUEST");
  });

});

describe("SSLCommerz callback endpoints", () => {
  it("accepts an IPN without transaction details without reaching the payment database", async () => {
    const response = await request(app)
      .post("/api/v1/payments/sslcommerz/ipn")
      .type("form")
      .send({});

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ received: true, verified: false });
  });

  it("redirects browser callbacks with missing validation data without confirming payment", async () => {
    const response = await request(app)
      .post("/api/v1/payments/sslcommerz/success")
      .type("form")
      .send({});

    expect(response.status).toBe(303);
    expect(response.headers.location).toContain("/customer/bookings?payment=unverified");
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

  it("logs request metadata without query string values", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});

    try {
      const response = await request(app).get("/api/v1/missing?token=private-value");
      const serializedLog = String(log.mock.calls.at(-1)?.[0]);
      const entry: unknown = JSON.parse(serializedLog);

      expect(response.headers["x-request-id"]).toBeDefined();
      expect(entry).toMatchObject({
        event: "http_request",
        method: "GET",
        path: "/api/v1/missing",
        status: 404,
      });
      expect(serializedLog).not.toContain("private-value");
    } finally {
      log.mockRestore();
    }
  });

  it("preserves the original API path when a mounted router handles the request", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});

    try {
      const response = await request(app).get("/api/v1/auth/providers");
      const entry: unknown = JSON.parse(String(log.mock.calls.at(-1)?.[0]));

      expect(response.status).toBe(200);
      expect(entry).toMatchObject({
        event: "http_request",
        path: "/api/v1/auth/providers",
        status: 200,
      });
    } finally {
      log.mockRestore();
    }
  });
});
