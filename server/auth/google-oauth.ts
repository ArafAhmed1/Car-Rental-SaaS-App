import { randomBytes, createHash } from "node:crypto";
import * as oidc from "openid-client";
import { AppError } from "../errors/app-error.js";

export interface GoogleIdentity {
  subject: string;
  email: string;
  name: string;
}

let clientPromise: Promise<oidc.Configuration> | undefined;

export function googleOAuthEnabled(): boolean {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim();

  if (!clientId && !clientSecret) {
    return false;
  }

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Google OAuth requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.",
    );
  }

  const redirect = new URL(redirectUri);
  if (process.env.NODE_ENV === "production") {
    const appUrlValue = process.env.APP_URL?.trim();
    if (!appUrlValue || redirect.protocol !== "https:") {
      throw new Error(
        "Production Google OAuth requires HTTPS redirect and APP_URL values.",
      );
    }

    const appUrl = new URL(appUrlValue);
    if (appUrl.protocol !== "https:" || appUrl.origin !== redirect.origin) {
      throw new Error(
        "Production Google OAuth redirect URI must use the APP_URL origin.",
      );
    }
  }

  if (
    redirect.protocol !== "https:" &&
    redirect.hostname !== "localhost" &&
    redirect.hostname !== "127.0.0.1"
  ) {
    throw new Error("Google OAuth redirect URI must use HTTPS.");
  }

  return true;
}

export function getGoogleRedirectUri(): string {
  if (!googleOAuthEnabled()) {
    throw new AppError(404, "OAUTH_UNAVAILABLE", "Google sign-in is unavailable.");
  }

  return process.env.GOOGLE_REDIRECT_URI!;
}

async function getGoogleClient(): Promise<oidc.Configuration> {
  if (!googleOAuthEnabled()) {
    throw new AppError(404, "OAUTH_UNAVAILABLE", "Google sign-in is unavailable.");
  }

  clientPromise ??= oidc.discovery(
    new URL("https://accounts.google.com"),
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
  );

  return clientPromise;
}

export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function hashOAuthState(state: string): string {
  return createHash("sha256").update(state).digest("hex");
}

export async function buildGoogleAuthorizationUrl(
  state: string,
  nonce: string,
  codeVerifier: string,
): Promise<URL> {
  const config = await getGoogleClient();
  const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);

  return oidc.buildAuthorizationUrl(config, {
    redirect_uri: getGoogleRedirectUri(),
    scope: "openid email profile",
    response_type: "code",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
}

export async function verifyGoogleCallback(
  callbackUrl: URL,
  state: string,
  nonce: string,
  codeVerifier: string,
): Promise<GoogleIdentity> {
  const config = await getGoogleClient();
  const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
    expectedState: state,
    expectedNonce: nonce,
    pkceCodeVerifier: codeVerifier,
    idTokenExpected: true,
  });
  const claims = tokens.claims();

  if (
    !claims ||
    typeof claims.sub !== "string" ||
    typeof claims.email !== "string" ||
    claims.email_verified !== true
  ) {
    throw new AppError(
      401,
      "OAUTH_IDENTITY_INVALID",
      "Google did not provide a verified account.",
    );
  }

  const claimName = claims.name;
  const fallbackName = claims.email.split("@")[0] ?? "Google user";
  const name =
    typeof claimName === "string" && claimName.trim()
      ? claimName.trim()
      : fallbackName;

  return {
    subject: claims.sub,
    email: claims.email,
    name: name.slice(0, 100),
  };
}
