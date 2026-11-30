import { randomBytes } from "node:crypto";
import { Router } from "express";
import { createOrganizationRequestSchema } from "../../../shared/auth.js";
import { requireOrganizationPermission } from "../../auth/organization-access.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { getPrismaClient } from "../../db/client.js";
import { AppError } from "../../errors/app-error.js";
import { requireSameOrigin } from "../../security/origin.js";

export const organizationRouter = Router();

function makeSlug(name: string): string {
  const stem = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 54);
  const slugStem = stem || "rental-business";
  const suffix = randomBytes(4).toString("hex");
  return `${slugStem}-${suffix}`;
}

organizationRouter.post(
  "/",
  requireAuth,
  requireSameOrigin,
  async (request, response) => {
    const parsed = createOrganizationRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new AppError(400, "INVALID_REQUEST", "Request body is invalid.");
    }

    if (!request.auth) {
      throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }

    const organization = await getPrismaClient().$transaction(async (transaction) => {
      const created = await transaction.organization.create({
        data: {
          name: parsed.data.name,
          slug: makeSlug(parsed.data.name),
        },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      });

      await transaction.organizationMember.create({
        data: {
          organizationId: created.id,
          userId: request.auth!.userId,
          role: "OWNER",
        },
      });

      return created;
    });

    response.status(201).json({
      organization: {
        ...organization,
        role: "OWNER",
      },
    });
  },
);

organizationRouter.get(
  "/:organizationId",
  requireAuth,
  requireOrganizationPermission("view"),
  (_request, response) => {
    response.json({ organization: response.locals.organization });
  },
);
