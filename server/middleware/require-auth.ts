import { errors, jwtVerify } from "jose";
import type { NextFunction, Request, Response } from "express";
import { getPrismaClient } from "../db/client.js";
import { AppError } from "../errors/app-error.js";
import {
  accessTokenVerification,
} from "../auth/tokens.js";
import { ACCESS_COOKIE } from "../auth/cookies.js";

export interface AuthContext {
  userId: string;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

function accessKey(): Uint8Array {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_ACCESS_SECRET must contain at least 32 bytes.");
  }
  return new TextEncoder().encode(secret);
}

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  const token: unknown = request.cookies?.[ACCESS_COOKIE];
  if (typeof token !== "string") {
    next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
    return;
  }

  let userId: string;
  let sessionId: string;

  try {
    const { payload } = await jwtVerify(token, accessKey(), {
      ...accessTokenVerification,
      requiredClaims: ["sub", "sid", "jti", "exp", "iss", "aud"],
    });

    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
      next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
      return;
    }

    userId = payload.sub;
    sessionId = payload.sid;
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
      return;
    }
    next(error);
    return;
  }

  const session = await getPrismaClient().authSession.findUnique({
    where: { id: sessionId },
    select: { userId: true, revokedAt: true },
  });

  if (!session || session.userId !== userId || session.revokedAt) {
    next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
    return;
  }

  request.auth = { userId, sessionId };
  next();
}
