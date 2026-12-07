import { afterEach, describe, expect, it, vi } from "vitest";
import { googleOAuthEnabled } from "./google-oauth.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Google OAuth configuration", () => {
  it("enables Google OAuth with complete credentials and a local callback", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "http://127.0.0.1:5173/api/v1/auth/oauth/google/callback",
    );

    expect(googleOAuthEnabled()).toBe(true);
  });

  it("keeps Google OAuth disabled when only a redirect URI is configured", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "http://localhost:3000/api/v1/auth/oauth/google/callback",
    );

    expect(googleOAuthEnabled()).toBe(false);
  });

  it("rejects a partial Google credential configuration", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "http://localhost:3000/api/v1/auth/oauth/google/callback",
    );

    expect(() => googleOAuthEnabled()).toThrow(
      "Google OAuth requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.",
    );
  });

  it("rejects a localhost callback in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://car-rental-saa-s-app.vercel.app");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "http://127.0.0.1:5173/api/v1/auth/oauth/google/callback",
    );

    expect(() => googleOAuthEnabled()).toThrow(
      "Production Google OAuth requires HTTPS redirect and APP_URL values.",
    );
  });

  it("accepts a secure production callback on the APP_URL origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://car-rental-saa-s-app.vercel.app");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "https://car-rental-saa-s-app.vercel.app/api/v1/auth/oauth/google/callback",
    );

    expect(googleOAuthEnabled()).toBe(true);
  });

  it("requires the production callback to use the APP_URL origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://car-rental-saa-s-app.vercel.app");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    vi.stubEnv(
      "GOOGLE_REDIRECT_URI",
      "https://another-domain.vercel.app/api/v1/auth/oauth/google/callback",
    );

    expect(() => googleOAuthEnabled()).toThrow(
      "Production Google OAuth redirect URI must use the APP_URL origin.",
    );
  });
});
