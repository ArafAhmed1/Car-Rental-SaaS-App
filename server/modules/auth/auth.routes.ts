import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import * as oidc from "openid-client";
import {
  accountTypeSchema,
  authMeResponseSchema,
  loginRequestSchema,
  registerRequestSchema,
  type AccountType,
} from "../../../shared/auth.js";
import {
  GOOGLE_STATE_COOKIE,
  REFRESH_COOKIE,
  clearAuthCookies,
  clearGoogleStateCookie,
  setAuthCookies,
  setGoogleStateCookie,
} from "../../auth/cookies.js";
import {
  buildGoogleAuthorizationUrl,
  createOAuthState,
  getGoogleRedirectUri,
  googleOAuthEnabled,
  hashOAuthState,
  verifyGoogleCallback,
} from "../../auth/google-oauth.js";
import {
  consumeOAuthState,
  createOAuthStateRecord,
  getPublicUser,
  loginUser,
  registerUser,
  revokeSessionFamily,
  rotateRefreshToken,
  signInWithGoogle,
} from "./auth.service.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireSameOrigin } from "../../security/origin.js";
import { AppError } from "../../errors/app-error.js";

export const authRouter = Router();

function authRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          code: "TOO_MANY_REQUESTS",
          message: "Too many authentication attempts. Try again later.",
        },
      });
    },
  });
}

function parseBody<T>(
  schema: { safeParse: (input: unknown) => { success: boolean; data?: T } },
  input: unknown,
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success || parsed.data === undefined) {
    throw new AppError(400, "INVALID_REQUEST", "Request body is invalid.");
  }
  return parsed.data;
}

function responseForUser(user: Awaited<ReturnType<typeof getPublicUser>>) {
  return authMeResponseSchema.parse({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
      accountType: user.accountType,
    },
    memberships: user.memberships,
  });
}

authRouter.get("/providers", (_request, response) => {
  response.json({ google: googleOAuthEnabled() });
});

authRouter.post(
  "/register",
  requireSameOrigin,
  authRateLimit(),
  async (request, response) => {
    const body = parseBody(registerRequestSchema, request.body);
    const result = await registerUser(body);
    const user = responseForUser(await getPublicUser(result.userId));

    setAuthCookies(response, result.session.accessToken, result.session.refreshToken);
    response.status(201).json(user);
  },
);

authRouter.post(
  "/login",
  requireSameOrigin,
  authRateLimit(),
  async (request, response) => {
    const body = parseBody(loginRequestSchema, request.body);
    const result = await loginUser(body);
    const user = responseForUser(await getPublicUser(result.userId));

    setAuthCookies(response, result.session.accessToken, result.session.refreshToken);
    response.json(user);
  },
);

authRouter.post(
  "/refresh",
  requireSameOrigin,
  authRateLimit(),
  async (request, response) => {
    const refreshToken: unknown = request.cookies?.[REFRESH_COOKIE];
    if (typeof refreshToken !== "string") {
      clearAuthCookies(response);
      throw new AppError(401, "INVALID_SESSION", "Your session has expired.");
    }

    const result = await rotateRefreshToken(refreshToken);
    if (result.kind !== "rotated") {
      clearAuthCookies(response);
      throw new AppError(401, "INVALID_SESSION", "Your session has expired.");
    }

    setAuthCookies(response, result.session.accessToken, result.session.refreshToken);
    response.status(204).end();
  },
);

authRouter.post(
  "/logout",
  requireSameOrigin,
  async (request, response) => {
    const refreshToken: unknown = request.cookies?.[REFRESH_COOKIE];
    if (typeof refreshToken === "string") {
      await revokeSessionFamily(refreshToken);
    }

    clearAuthCookies(response);
    response.status(204).end();
  },
);

authRouter.get("/me", requireAuth, async (request, response) => {
  if (!request.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  response.json(responseForUser(await getPublicUser(request.auth.userId)));
});

authRouter.get(
  "/oauth/google",
  authRateLimit(),
  async (request, response) => {
    if (!googleOAuthEnabled()) {
      throw new AppError(404, "OAUTH_UNAVAILABLE", "Google sign-in is unavailable.");
    }

    const parsedAccountType = accountTypeSchema.safeParse(
      request.query.accountType ?? "CUSTOMER",
    );
    if (!parsedAccountType.success) {
      throw new AppError(400, "INVALID_ACCOUNT_TYPE", "Account type is invalid.");
    }

    const state = createOAuthState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();

    await createOAuthStateRecord(
      hashOAuthState(state),
      nonce,
      codeVerifier,
      parsedAccountType.data,
    );
    const authorizationUrl = await buildGoogleAuthorizationUrl(
      state,
      nonce,
      codeVerifier,
    );

    setGoogleStateCookie(response, state);
    response.redirect(302, authorizationUrl.href);
  },
);

function loginRedirect(error: string): string {
  const appUrl = process.env.APP_URL ?? "http://localhost:5173";
  const destination = new URL("/login", appUrl);
  destination.searchParams.set("error", error);
  return destination.href;
}

function postAuthRedirect(accountType: AccountType): string {
  const appUrl = process.env.APP_URL ?? "http://localhost:5173";
  const path = accountType === "RENTAL_BUSINESS" ? "/dashboard" : "/";
  return new URL(path, appUrl).href;
}

authRouter.get(
  "/oauth/google/callback",
  authRateLimit(),
  async (request, response) => {
    const state = typeof request.query.state === "string" ? request.query.state : "";
    const stateCookie: unknown = request.cookies?.[GOOGLE_STATE_COOKIE];
    clearGoogleStateCookie(response);

    if (!state || typeof stateCookie !== "string" || stateCookie !== state) {
      throw new AppError(400, "OAUTH_STATE_INVALID", "Google sign-in could not be verified.");
    }

    const transaction = await consumeOAuthState(hashOAuthState(state));
    if (!transaction) {
      throw new AppError(400, "OAUTH_STATE_EXPIRED", "Google sign-in has expired. Try again.");
    }

    if (typeof request.query.error === "string") {
      response.redirect(303, loginRedirect("google_cancelled"));
      return;
    }

    try {
      const callbackUrl = new URL(request.originalUrl, getGoogleRedirectUri());
      const identity = await verifyGoogleCallback(
        callbackUrl,
        state,
        transaction.nonce,
        transaction.codeVerifier,
      );
      const result = await signInWithGoogle(identity, transaction.accountType);
      const user = await getPublicUser(result.userId);

      setAuthCookies(response, result.session.accessToken, result.session.refreshToken);
      response.redirect(303, postAuthRedirect(user.accountType));
    } catch (error) {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(`Google OAuth callback failed (${errorName}).`);
      response.redirect(303, loginRedirect("google_failed"));
    }
  },
);
