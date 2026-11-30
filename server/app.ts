import express from "express";
import type { HealthResponse } from "../shared/health.js";

export const app = express();

app.disable("x-powered-by");

app.get("/api/v1/health", (_request, response) => {
  const body: HealthResponse = {
    status: "ok",
    service: "fleetflow-api",
  };

  response.status(200).json(body);
});

app.use((_request, response) => {
  response.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Route not found.",
    },
  });
});
