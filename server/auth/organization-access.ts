import type { Request, Response, NextFunction } from "express";
import type { OrganizationRole } from "../../generated/prisma/enums.js";
import { z } from "zod";
import { getPrismaClient } from "../db/client.js";
import { AppError } from "../errors/app-error.js";
import {
  roleCan,
  type OrganizationPermission,
} from "./permissions.js";

export interface OrganizationContext {
  id: string;
  name: string;
  slug: string;
  role: OrganizationRole;
}

declare global {
  namespace Express {
    interface Locals {
      organization?: OrganizationContext;
    }
  }
}

export function requireOrganizationPermission(
  permission: OrganizationPermission,
) {
  return async (
    request: Request,
    response: Response,
    next: NextFunction,
  ): Promise<void> => {
    const userId = request.auth?.userId;
    const organizationId = request.params.organizationId;

    if (!userId) {
      next(new AppError(401, "UNAUTHENTICATED", "Sign in to continue."));
      return;
    }

    if (typeof organizationId !== "string" || !organizationId) {
      next(new AppError(400, "INVALID_ORGANIZATION", "Organization is invalid."));
      return;
    }

    if (!z.string().uuid().safeParse(organizationId).success) {
      next(new AppError(400, "INVALID_ORGANIZATION", "Organization is invalid."));
      return;
    }

    const membership = await getPrismaClient().organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
      include: {
        organization: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!membership || !roleCan(membership.role, permission)) {
      next(new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found."));
      return;
    }

    response.locals.organization = {
      ...membership.organization,
      role: membership.role,
    };
    next();
  };
}
