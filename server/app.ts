import cookieParser from "cookie-parser";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { authRouter } from "./modules/auth/auth.routes.js";
import { organizationRouter } from "./modules/organizations/organization.routes.js";
import { organizationVehiclesRouter } from "./modules/vehicles/organization.routes.js";
import { storefrontRouter } from "./modules/public/storefront.routes.js";
import { bookingRouter, customerBookingsRouter } from "./modules/bookings/booking.routes.js";
import { availabilityRouter, organizationMaintenanceRouter } from "./modules/availability/availability.routes.js";
import { paymentRouter } from "./modules/payments/payment.routes.js";
import { organizationDashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { organizationStaffRouter } from "./modules/organizations/staff.routes.js";
import { checkDatabaseConnection } from "./db/client.js";
import { AppError, isUniqueConstraintError } from "./errors/app-error.js";
import type {
  DatabaseHealthResponse,
  HealthResponse,
} from "../shared/health.js";
import { applyApiSecurityHeaders, requestLogger } from "./middleware/production-hardening.js";

export const app = express();

app.disable("x-powered-by");
app.use(applyApiSecurityHeaders);
app.use(requestLogger);
if (process.env.VERCEL === "1") {
  app.set("trust proxy", 1);
}

app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: false, limit: "16kb" }));
app.use(cookieParser());

app.use("/api/v1/auth", authRouter);
app.use(
  "/api/v1/organizations/:organizationId/vehicles",
  organizationVehiclesRouter,
);
app.use("/api/v1/organizations/:organizationId", organizationDashboardRouter);
app.use("/api/v1/organizations/:organizationId/members", organizationStaffRouter);
app.use("/api/v1/organizations", organizationRouter);
app.use("/api/v1/public", storefrontRouter);
app.use("/api/v1/public", availabilityRouter);
app.use("/api/v1/bookings", bookingRouter);
app.use("/api/v1/me", customerBookingsRouter);
app.use("/api/v1/payments", paymentRouter);
app.use("/api/v1/organizations/:organizationId/vehicles", organizationMaintenanceRouter);

app.get("/api/v1/health", (_request, response) => {
  const body: HealthResponse = {
    status: "ok",
    service: "fleetflow-api",
  };

  response.status(200).json(body);
});

app.get("/api/v1/health/database", async (_request, response) => {
  try {
    await checkDatabaseConnection();
    const body: DatabaseHealthResponse = {
      status: "ok",
      service: "fleetflow-database",
    };

    response.status(200).json(body);
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Database health check failed (${errorName}).`);

    response.status(503).json({
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database is unavailable.",
      },
    });
  }
});

app.use((_request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Route not found.",
    },
  });
});

const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    response.status(error.status).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  if (isUniqueConstraintError(error)) {
    response.status(409).json({
      error: {
        code: "RESOURCE_CONFLICT",
        message: "A record with the provided details already exists.",
      },
    });
    return;
  }

  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "entity.parse.failed") {
      response.status(400).json({
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON." },
      });
      return;
    }
    if (error.type === "entity.too.large") {
      response.status(413).json({
        error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large." },
      });
      return;
    }
  }

  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error(`Unhandled API request error (${errorName}).`);
  response.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    },
  });
};

app.use(errorHandler);
