import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { performance } from "node:perf_hooks";

export const applyApiSecurityHeaders: RequestHandler = (_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  next();
};

export const requestLogger: RequestHandler = (request, response, next) => {
  const requestId = randomUUID();
  const path = request.path;
  const startedAt = performance.now();
  response.setHeader("X-Request-Id", requestId);
  response.once("finish", () => {
    console.info(
      JSON.stringify({
        event: "http_request",
        requestId,
        method: request.method,
        path,
        status: response.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      }),
    );
  });
  next();
};
