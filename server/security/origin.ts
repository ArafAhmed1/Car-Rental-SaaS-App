import type { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/app-error.js";

function applicationOrigins(): Set<string> {
  const applicationUrl = new URL(
    process.env.APP_URL ?? "http://localhost:5173",
  );
  const origins = new Set([applicationUrl.origin]);
  const localHosts = ["localhost", "127.0.0.1"];

  if (
    process.env.NODE_ENV !== "production" &&
    localHosts.includes(applicationUrl.hostname)
  ) {
    applicationUrl.hostname =
      applicationUrl.hostname === "localhost" ? "127.0.0.1" : "localhost";
    origins.add(applicationUrl.origin);
  }

  return origins;
}

export function requireSameOrigin(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  let requestOrigin = request.get("origin");
  if (!requestOrigin) {
    const referer = request.get("referer");
    try {
      requestOrigin = referer ? new URL(referer).origin : undefined;
    } catch {
      requestOrigin = undefined;
    }
  }

  if (!requestOrigin || !applicationOrigins().has(requestOrigin)) {
    next(new AppError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed."));
    return;
  }

  next();
}
