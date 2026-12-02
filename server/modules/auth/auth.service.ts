import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import {
  type AccountType,
  OAuthProvider,
  Prisma,
  type PrismaClient,
} from "../../../generated/prisma/client.js";
import { REFRESH_TOKEN_TTL_SECONDS } from "../../auth/cookies.js";
import {
  createOpaqueToken,
  hashToken,
  signAccessToken,
} from "../../auth/tokens.js";
import { AppError } from "../../errors/app-error.js";
import type { GoogleIdentity } from "../../auth/google-oauth.js";
import { getPrismaClient } from "../../db/client.js";

type AuthDbClient = Prisma.TransactionClient | PrismaClient;

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
  accountType: AccountType;
  memberships: {
    organizationId: string;
    name: string;
    slug: string;
    role: string;
  }[];
}

interface LoginInput {
  email: string;
  password: string;
}

interface RegisterInput extends LoginInput {
  name: string;
  accountType: AccountType;
}

const refreshLifetimeMs = REFRESH_TOKEN_TTL_SECONDS * 1000;

async function issueSession(
  db: AuthDbClient,
  userId: string,
  familyId = randomUUID(),
): Promise<IssuedSession> {
  const sessionId = randomUUID();
  const refreshToken = createOpaqueToken();
  const accessToken = await signAccessToken(userId, sessionId);

  await db.authSession.create({
    data: {
      id: sessionId,
      familyId,
      userId,
      refreshTokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + refreshLifetimeMs),
    },
  });

  return { accessToken, refreshToken };
}

export async function getPublicUser(userId: string): Promise<PublicUser> {
  const user = await getPrismaClient().user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerifiedAt: true,
      accountType: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          organizationId: true,
          role: true,
          organization: { select: { name: true, slug: true } },
        },
      },
    },
  });

  if (!user) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    accountType: user.accountType,
    memberships: user.memberships.map((membership) => ({
      organizationId: membership.organizationId,
      name: membership.organization.name,
      slug: membership.organization.slug,
      role: membership.role,
    })),
  };
}

export async function registerUser(
  input: RegisterInput,
): Promise<{ userId: string; session: IssuedSession }> {
  const db = getPrismaClient();
  const email = input.email.trim().toLowerCase();
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });
  const userId = randomUUID();

  try {
    const session = await db.$transaction(async (transaction) => {
      await transaction.user.create({
        data: {
          id: userId,
          name: input.name.trim(),
          email,
          passwordHash,
          accountType: input.accountType,
        },
      });

      return issueSession(transaction, userId);
    });

    return { userId, session };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with that email already exists.");
    }
    throw error;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function loginUser(
  input: LoginInput,
): Promise<{ userId: string; session: IssuedSession }> {
  const db = getPrismaClient();
  const user = await db.user.findUnique({
    where: { email: input.email.trim().toLowerCase() },
    select: { id: true, passwordHash: true },
  });

  if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, input.password))) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  return {
    userId: user.id,
    session: await issueSession(db, user.id),
  };
}

export type RefreshResult =
  | { kind: "rotated"; userId: string; session: IssuedSession }
  | { kind: "invalid" };

export async function rotateRefreshToken(
  rawToken: string,
): Promise<RefreshResult> {
  const db = getPrismaClient();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const newSessionId = randomUUID();
  const newRefreshToken = createOpaqueToken();
  let rotatedUserId: string | undefined;

  const result = await db.$transaction(async (transaction) => {
    const current = await transaction.authSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      select: {
        id: true,
        familyId: true,
        userId: true,
        expiresAt: true,
        consumedAt: true,
        revokedAt: true,
      },
    });

    if (!current) {
      return "invalid" as const;
    }

    if (current.consumedAt) {
      await transaction.authSession.updateMany({
        where: { familyId: current.familyId, revokedAt: null },
        data: { revokedAt: now },
      });
      return "reused" as const;
    }

    if (current.revokedAt || current.expiresAt <= now) {
      return "invalid" as const;
    }

    rotatedUserId = current.userId;
    const newAccessToken = await signAccessToken(current.userId, newSessionId);
    await transaction.authSession.create({
      data: {
        id: newSessionId,
        familyId: current.familyId,
        userId: current.userId,
        refreshTokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(now.getTime() + refreshLifetimeMs),
      },
    });

    const update = await transaction.authSession.updateMany({
      where: {
        id: current.id,
        consumedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        consumedAt: now,
      },
    });

    if (update.count !== 1) {
      await transaction.authSession.delete({ where: { id: newSessionId } });
      const latest = await transaction.authSession.findUnique({
        where: { id: current.id },
        select: { consumedAt: true, familyId: true },
      });
      if (latest?.consumedAt) {
        await transaction.authSession.updateMany({
          where: { familyId: latest.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return "reused" as const;
      }
      return "invalid" as const;
    }

    await transaction.authSession.update({
      where: { id: current.id },
      data: { replacedBySessionId: newSessionId },
    });

    return {
      kind: "rotated" as const,
      accessToken: newAccessToken,
    };
  });

  if (result === "reused" || result === "invalid") {
    return { kind: "invalid" };
  }

  if (!rotatedUserId) {
    throw new Error("Refresh rotation completed without its session context.");
  }

  return {
    kind: "rotated",
    userId: rotatedUserId,
    session: {
      accessToken: result.accessToken,
      refreshToken: newRefreshToken,
    },
  };
}

export async function revokeSessionFamily(rawToken: string): Promise<void> {
  const db = getPrismaClient();
  const session = await db.authSession.findUnique({
    where: { refreshTokenHash: hashToken(rawToken) },
    select: { familyId: true },
  });

  if (!session) {
    return;
  }

  await db.authSession.updateMany({
    where: { familyId: session.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function consumeOAuthState(
  stateHash: string,
): Promise<{ nonce: string; codeVerifier: string; accountType: AccountType } | null> {
  const db = getPrismaClient();
  const now = new Date();

  return db.$transaction(async (transaction) => {
    const stored = await transaction.oAuthState.findUnique({
      where: { stateHash },
      select: {
        id: true,
        nonce: true,
        codeVerifier: true,
        accountType: true,
        expiresAt: true,
      },
    });

    if (!stored || stored.expiresAt <= now) {
      if (stored) {
        await transaction.oAuthState.delete({ where: { id: stored.id } });
      }
      return null;
    }

    const deleted = await transaction.oAuthState.deleteMany({
      where: { id: stored.id, stateHash, expiresAt: { gt: now } },
    });

    return deleted.count === 1
      ? {
          nonce: stored.nonce,
          codeVerifier: stored.codeVerifier,
          accountType: stored.accountType,
        }
      : null;
  });
}

export async function signInWithGoogle(
  identity: GoogleIdentity,
  accountType: AccountType,
): Promise<{ userId: string; session: IssuedSession }> {
  const db = getPrismaClient();
  const email = identity.email.trim().toLowerCase();

  return db.$transaction(async (transaction) => {
    const existingAccount = await transaction.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: OAuthProvider.GOOGLE,
          providerAccountId: identity.subject,
        },
      },
      select: { userId: true },
    });

    let userId: string;
    if (existingAccount) {
      userId = existingAccount.userId;
    } else {
      const existingUser = await transaction.user.findUnique({
        where: { email },
        select: { id: true },
      });

      userId = existingUser?.id ?? randomUUID();
      if (!existingUser) {
        await transaction.user.create({
          data: {
            id: userId,
            name: identity.name,
            email,
            emailVerifiedAt: new Date(),
            accountType,
          },
        });
      } else {
        await transaction.user.update({
          where: { id: userId },
          data: { emailVerifiedAt: new Date() },
        });
      }

      await transaction.oAuthAccount.create({
        data: {
          userId,
          provider: OAuthProvider.GOOGLE,
          providerAccountId: identity.subject,
        },
      });
    }

    return {
      userId,
      session: await issueSession(transaction, userId),
    };
  });
}

export async function createOAuthStateRecord(
  stateHash: string,
  nonce: string,
  codeVerifier: string,
  accountType: AccountType = "CUSTOMER",
): Promise<void> {
  const db = getPrismaClient();
  const now = new Date();
  await db.$transaction(async (transaction) => {
    await transaction.oAuthState.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await transaction.oAuthState.create({
      data: {
        stateHash,
        nonce,
        codeVerifier,
        accountType,
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      },
    });
  });
}
