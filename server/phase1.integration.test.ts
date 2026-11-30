import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./auth/cookies.js";
import {
  consumeOAuthState,
  createOAuthStateRecord,
} from "./modules/auth/auth.service.js";
import { hashOAuthState } from "./auth/google-oauth.js";
import { hashToken } from "./auth/tokens.js";
import { accessTokenVerification } from "./auth/tokens.js";
import { getPrismaClient } from "./db/client.js";
import { app } from "./app.js";

const enabled = process.env.RUN_DB_INTEGRATION === "true";
const origin = process.env.APP_URL ?? "http://localhost:5173";
const prisma = getPrismaClient;

describe.skipIf(!enabled)("Phase 1 Neon integration", () => {
  const suffix = randomUUID();
  const emailA = `phase1-a-${suffix}@example.test`;
  const emailB = `phase1-b-${suffix}@example.test`;
  const password = "test-only-password-123";
  const agentA = request.agent(app);
  const agentB = request.agent(app);
  const organizationIds: string[] = [];
  const oauthStateHashes: string[] = [];
  let userAId: string | undefined;
  let userBId: string | undefined;
  let initialRefreshToken: string | undefined;

  afterAll(async () => {
    const db = prisma();
    if (organizationIds.length > 0) {
      await db.organization.deleteMany({
        where: { id: { in: organizationIds } },
      });
    }
    const userIds = [userAId, userBId].filter(
      (id): id is string => id !== undefined,
    );
    if (userIds.length > 0) {
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (oauthStateHashes.length > 0) {
      await db.oAuthState.deleteMany({
        where: { stateHash: { in: oauthStateHashes } },
      });
    }
  });

  it("registers a user with a hashed password and HttpOnly cookies", async () => {
    const response = await agentA
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Phase One User", email: emailA, password });

    expect(response.status).toBe(201);
    expect(response.body.user.email).toBe(emailA);
    expect(response.body).not.toHaveProperty("passwordHash");
    const cookies = asCookieList(response.headers["set-cookie"]);
    userAId = response.body.user.id as string;
    initialRefreshToken = getCookieValue(cookies, REFRESH_COOKIE);
    expect(cookies.some((cookie) => cookie.startsWith(`${ACCESS_COOKIE}=`))).toBe(true);
    expect(initialRefreshToken).toBeTruthy();
    expect(cookies.every((cookie) => /httponly/i.test(cookie))).toBe(true);
    expect(cookies.some((cookie) => cookie.includes("Path=/api/v1/auth"))).toBe(true);

    const user = await prisma().user.findUnique({
      where: { email: emailA },
      select: { id: true, passwordHash: true },
    });
    expect(user?.passwordHash).not.toBe(password);
    expect(user?.passwordHash).toBeTruthy();
    expect(await argon2.verify(user!.passwordHash!, password)).toBe(true);
    expect(user?.id).toBe(userAId);

    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({
        name: "Duplicate User",
        email: emailA.toUpperCase(),
        password,
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_IN_USE");
  });

  it("logs in case-insensitively and creates a tenant owner", async () => {
    const login = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", origin)
      .send({ email: emailA.toUpperCase(), password });

    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe(emailA);

    const creation = await agentA
      .post("/api/v1/organizations")
      .set("Origin", origin)
      .send({ name: "Phase One Rentals" });

    expect(creation.status).toBe(201);
    expect(creation.body.organization.role).toBe("OWNER");
    const organizationId = creation.body.organization.id as string;
    organizationIds.push(organizationId);

    const membership = await prisma().organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: userAId!,
        },
      },
    });
    expect(membership?.role).toBe("OWNER");
  });

  it("rejects an expired access token", async () => {
    const secret = process.env.JWT_ACCESS_SECRET;
    expect(secret).toBeTruthy();
    const now = Math.floor(Date.now() / 1000);
    const expiredToken = await new SignJWT({ sid: randomUUID() })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(userAId!)
      .setIssuer(accessTokenVerification.issuer)
      .setAudience(accessTokenVerification.audience)
      .setJti(randomUUID())
      .setIssuedAt(now - 120)
      .setExpirationTime(now - 60)
      .sign(new TextEncoder().encode(secret));

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${ACCESS_COOKIE}=${expiredToken}`);
    expect(response.status).toBe(401);
  });

  it("does not disclose an organization to a non-member", async () => {
    const registration = await agentB
      .post("/api/v1/auth/register")
      .set("Origin", origin)
      .send({ name: "Another User", email: emailB, password });

    expect(registration.status).toBe(201);
    userBId = registration.body.user.id as string;

    const invalidOrganizationId = await agentB.get(
      "/api/v1/organizations/not-a-uuid",
    );
    expect(invalidOrganizationId.status).toBe(400);
    expect(invalidOrganizationId.body.error.code).toBe("INVALID_ORGANIZATION");

    const firstOrganizationId = organizationIds[0];
    expect(firstOrganizationId).toBeTruthy();

    const response = await agentB.get(
      `/api/v1/organizations/${firstOrganizationId}`,
    );
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
  });

  it("rotates refresh tokens and revokes the family when an old token is reused", async () => {
    expect(initialRefreshToken).toBeTruthy();
    const cookies = await prisma().authSession.findMany({
      where: { refreshTokenHash: hashToken(initialRefreshToken!) },
      select: { id: true, familyId: true, refreshTokenHash: true },
    });
    expect(cookies).toHaveLength(1);

    const response = await agentA
      .post("/api/v1/auth/refresh")
      .set("Origin", origin);
    expect(response.status).toBe(204);

    const setCookies = asCookieList(response.headers["set-cookie"]);
    const refreshCookie = setCookies.find((cookie) =>
      cookie.startsWith(`${REFRESH_COOKIE}=`),
    );
    expect(refreshCookie).toBeTruthy();
    const oldSession = cookies[0]!;
    const oldToken = await prisma().authSession.findUnique({
      where: { id: oldSession.id },
      select: { replacedBySessionId: true, consumedAt: true },
    });
    expect(oldToken?.consumedAt).toBeTruthy();
    expect(oldToken?.replacedBySessionId).toBeTruthy();

    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", `${REFRESH_COOKIE}=${initialRefreshToken}`);
    expect(replay.status).toBe(401);

    const family = await prisma().authSession.findMany({
      where: { familyId: oldSession.familyId },
      select: { revokedAt: true },
    });
    expect(family.length).toBeGreaterThan(1);
    expect(family.every((session) => session.revokedAt !== null)).toBe(true);

    const protectedResponse = await agentA.get("/api/v1/auth/me");
    expect(protectedResponse.status).toBe(401);
  });

  it("revokes the active session on logout", async () => {
    const logout = await agentB
      .post("/api/v1/auth/logout")
      .set("Origin", origin);
    expect(logout.status).toBe(204);

    const protectedResponse = await agentB.get("/api/v1/auth/me");
    expect(protectedResponse.status).toBe(401);
  });

  it("consumes OAuth state once", async () => {
    const state = randomUUID() + suffix;
    const stateHash = hashOAuthState(state);
    oauthStateHashes.push(stateHash);
    await createOAuthStateRecord(stateHash, randomUUID(), randomUUID());

    expect(await consumeOAuthState(stateHash)).not.toBeNull();
    expect(await consumeOAuthState(stateHash)).toBeNull();
  });
});

function getCookieValue(cookies: string[], name: string): string | undefined {
  const header = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  if (!header) {
    return undefined;
  }

  const firstPart = header.split(";", 1)[0];
  return firstPart?.slice(name.length + 1);
}

function asCookieList(header: string | string[] | undefined): string[] {
  if (typeof header === "string") {
    return [header];
  }
  return header ?? [];
}
