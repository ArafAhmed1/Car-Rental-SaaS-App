import type { Response } from "express";

export const ACCESS_COOKIE = "fleetflow_access";
export const REFRESH_COOKIE = "fleetflow_refresh";
export const GOOGLE_STATE_COOKIE = "fleetflow_google_state";

export const ACCESS_TOKEN_TTL_SECONDS = 10 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

function cookieOptions(maxAge: number, path: string) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path,
    maxAge,
  };
}

export function setAuthCookies(
  response: Response,
  accessToken: string,
  refreshToken: string,
): void {
  response.cookie(
    ACCESS_COOKIE,
    accessToken,
    cookieOptions(ACCESS_TOKEN_TTL_SECONDS * 1000, "/"),
  );
  response.cookie(
    REFRESH_COOKIE,
    refreshToken,
    cookieOptions(REFRESH_TOKEN_TTL_SECONDS * 1000, "/api/v1/auth"),
  );
}

export function clearAuthCookies(response: Response): void {
  response.clearCookie(ACCESS_COOKIE, cookieOptions(0, "/"));
  response.clearCookie(REFRESH_COOKIE, cookieOptions(0, "/api/v1/auth"));
}

export function setGoogleStateCookie(response: Response, state: string): void {
  response.cookie(
    GOOGLE_STATE_COOKIE,
    state,
    cookieOptions(10 * 60 * 1000, "/api/v1/auth/oauth/google"),
  );
}

export function clearGoogleStateCookie(response: Response): void {
  response.clearCookie(
    GOOGLE_STATE_COOKIE,
    cookieOptions(0, "/api/v1/auth/oauth/google"),
  );
}
