import express from "express";
import { checkDatabaseConnection } from "./db/client.js";
import type {
  DatabaseHealthResponse,
  HealthResponse,
} from "../shared/health.js";

export const app = express();

app.disable("x-powered-by");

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
