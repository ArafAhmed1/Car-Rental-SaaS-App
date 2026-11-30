import type { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/app-error.js";

function applicationOrigin(): string {
  const appUrl = process.env.APP_URL ?? "http://localhost:5173";
  return new URL(appUrl).origin;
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

  if (!requestOrigin || requestOrigin !== applicationOrigin()) {
    next(new AppError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed."));
    return;
  }

  next();
}
