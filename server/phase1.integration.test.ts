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

describe.skipIf(!enabled)("Phase 1 and 2 Neon integration", () => {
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
  let organizationSlug: string | undefined;
  let vehicleAId: string | undefined;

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
    organizationSlug = creation.body.organization.slug as string;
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

  it("creates, filters, publishes, edits, and archives organization vehicles", async () => {
    const organizationId = organizationIds[0];
    expect(organizationId).toBeTruthy();
    expect(organizationSlug).toBeTruthy();

    const creation = await agentA
      .post(`/api/v1/organizations/${organizationId}/vehicles`)
      .set("Origin", origin)
      .send({
        make: "Honda",
        model: "Civic",
        year: 2024,
        description: "A comfortable city sedan.",
        category: "SEDAN",
        seats: 5,
        transmission: "AUTOMATIC",
        fuelType: "HYBRID",
        dailyRateMinor: 350_000,
        currency: "BDT",
        pickupLocation: "Gulshan, Dhaka",
        features: ["Bluetooth", "Backup camera"],
        images: [
          {
            imageUrl: "https://images.example.test/civic-before.jpg",
            altText: "Civic front",
          },
        ],
      });

    expect(creation.status).toBe(201);
    expect(creation.body.vehicle.status).toBe("DRAFT");
    vehicleAId = creation.body.vehicle.id as string;
    expect(creation.body.vehicle.images).toHaveLength(1);
    expect(creation.body.vehicle.organizationId).toBe(organizationId);

    const hidden = await request(app).get(
      `/api/v1/public/organizations/${organizationSlug}/vehicles`,
    );
    expect(hidden.status).toBe(200);
    expect(hidden.body.total).toBe(0);

    const publish = await agentA
      .patch(`/api/v1/organizations/${organizationId}/vehicles/${vehicleAId}`)
      .set("Origin", origin)
      .send({
        status: "AVAILABLE",
        images: [
          {
            imageUrl: "https://images.example.test/civic-after.jpg",
            altText: "Civic side",
          },
        ],
      });
    expect(publish.status).toBe(200);
    expect(publish.body.vehicle.status).toBe("AVAILABLE");
    expect(publish.body.vehicle.images).toHaveLength(1);
    expect(publish.body.vehicle.images[0].imageUrl).toContain("civic-after");

    const filtered = await request(app).get(
      `/api/v1/public/organizations/${organizationSlug}/vehicles?category=SEDAN&transmission=AUTOMATIC&seats=5&location=Gulshan&minDailyRateMinor=300000&maxDailyRateMinor=400000&sort=price_asc&pageSize=1`,
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.vehicles[0].id).toBe(vehicleAId);

    const detail = await request(app).get(
      `/api/v1/public/vehicles/${vehicleAId}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.vehicle.description).toBe("A comfortable city sedan.");
    expect(detail.body.organization.slug).toBe(organizationSlug);

    const archive = await agentA
      .post(`/api/v1/organizations/${organizationId}/vehicles/${vehicleAId}/archive`)
      .set("Origin", origin);
    expect(archive.status).toBe(200);
    expect(archive.body.vehicle.status).toBe("ARCHIVED");

    const archivedListing = await request(app).get(
      `/api/v1/public/organizations/${organizationSlug}/vehicles`,
    );
    expect(archivedListing.body.total).toBe(0);

    const unarchive = await agentA
      .post(`/api/v1/organizations/${organizationId}/vehicles/${vehicleAId}/unarchive`)
      .set("Origin", origin);
    expect(unarchive.status).toBe(200);
    expect(unarchive.body.vehicle.status).toBe("UNAVAILABLE");

    const malformedId = await agentA.get(
      `/api/v1/organizations/${organizationId}/vehicles/not-a-uuid`,
    );
    expect(malformedId.status).toBe(400);
    expect(malformedId.body.error.code).toBe("INVALID_REQUEST");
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

    const vehicleList = await agentB.get(
      `/api/v1/organizations/${organizationIds[0]}/vehicles`,
    );
    expect(vehicleList.status).toBe(404);
    expect(vehicleList.body.error.code).toBe("ORGANIZATION_NOT_FOUND");

    const vehicleUpdate = await agentB
      .patch(
        `/api/v1/organizations/${organizationIds[0]}/vehicles/${vehicleAId}`,
      )
      .set("Origin", origin)
      .send({ dailyRateMinor: 1 });
    expect(vehicleUpdate.status).toBe(404);
  });

  it("provides the repeatable seeded demo storefronts", async () => {
    const cityDrive = await prisma().organization.findUnique({
      where: { slug: "citydrive" },
      select: { id: true },
    });
    expect(cityDrive).toBeTruthy();
    const vehicles = await prisma().vehicle.findMany({
      where: { organizationId: cityDrive!.id, status: "AVAILABLE" },
      select: { id: true, dailyRateMinor: true },
    });
    expect(vehicles).toHaveLength(3);

    const secondPage = await request(app).get(
      "/api/v1/public/organizations/citydrive/vehicles?sort=price_asc&page=2&pageSize=1",
    );
    expect(secondPage.status).toBe(200);
    expect(secondPage.body.total).toBe(3);
    expect(secondPage.body.page).toBe(2);
    expect(secondPage.body.vehicles).toHaveLength(1);

    const suvOnly = await request(app).get(
      "/api/v1/public/organizations/citydrive/vehicles?category=SUV",
    );
    expect(suvOnly.status).toBe(200);
    expect(suvOnly.body.total).toBe(1);
    expect(suvOnly.body.vehicles[0].category).toBe("SUV");

    const directory = await request(app).get("/api/v1/public/organizations");
    expect(directory.status).toBe(200);
    expect(directory.body.organizations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slug: "citydrive", vehicleCount: 3 }),
        expect.objectContaining({ slug: "premium-wheels", vehicleCount: 3 }),
      ]),
    );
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
