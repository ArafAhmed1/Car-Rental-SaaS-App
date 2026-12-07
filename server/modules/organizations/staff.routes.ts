import { Router } from "express";
import { z } from "zod";
import { addStaffRequestSchema, updateStaffRequestSchema } from "../../../shared/phase5.js";
import { requireOrganizationPermission } from "../../auth/organization-access.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { AppError } from "../../errors/app-error.js";
import { requireSameOrigin } from "../../security/origin.js";
import { getPrismaClient } from "../../db/client.js";

export const organizationStaffRouter = Router({ mergeParams: true });
const uuidSchema = z.string().uuid();

function organizationId(request: { params: Record<string, unknown> }) {
  const result = uuidSchema.safeParse(request.params.organizationId);
  if (!result.success) throw new AppError(400, "INVALID_ORGANIZATION", "Organization ID is invalid.");
  return result.data;
}

organizationStaffRouter.get("/", requireAuth, requireOrganizationPermission("manageStaff"), async (request, response) => {
  const members = await getPrismaClient().organizationMember.findMany({
    where: { organizationId: organizationId(request) },
    orderBy: { createdAt: "asc" },
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  response.json({ members });
});

organizationStaffRouter.post("/", requireAuth, requireSameOrigin, requireOrganizationPermission("manageStaff"), async (request, response) => {
  const parsed = addStaffRequestSchema.safeParse(request.body);
  if (!parsed.success) throw new AppError(400, "INVALID_REQUEST", "Staff email or role is invalid.");
  const actorRole = response.locals.organization?.role;
  if (actorRole === "ADMIN" && parsed.data.role === "ADMIN") {
    throw new AppError(403, "ROLE_NOT_ALLOWED", "Only an owner can assign the admin role.");
  }
  const organizationIdValue = organizationId(request);
  const user = await getPrismaClient().user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    select: { id: true },
  });
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "That person must create a DriveSuite account before they can be added.");
  const member = await getPrismaClient().organizationMember.create({
    data: { organizationId: organizationIdValue, userId: user.id, role: parsed.data.role },
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  response.status(201).json({ member });
});

organizationStaffRouter.patch("/:memberId", requireAuth, requireSameOrigin, requireOrganizationPermission("manageStaff"), async (request, response) => {
  const memberId = uuidSchema.safeParse(request.params.memberId);
  const parsed = updateStaffRequestSchema.safeParse(request.body);
  if (!memberId.success || !parsed.success) throw new AppError(400, "INVALID_REQUEST", "Staff update is invalid.");
  if (response.locals.organization?.role === "ADMIN" && parsed.data.role === "ADMIN") {
    throw new AppError(403, "ROLE_NOT_ALLOWED", "Only an owner can assign the admin role.");
  }
  const organizationIdValue = organizationId(request);
  const current = await getPrismaClient().organizationMember.findFirst({
    where: { id: memberId.data, organizationId: organizationIdValue },
    select: { id: true, role: true },
  });
  if (!current) throw new AppError(404, "STAFF_MEMBER_NOT_FOUND", "Staff member not found.");
  if (current.role === "OWNER") {
    if (response.locals.organization?.role === "ADMIN") throw new AppError(403, "ROLE_NOT_ALLOWED", "Only the owner can manage owner access.");
    throw new AppError(409, "OWNER_ROLE_PROTECTED", "The organization owner cannot be changed through staff management.");
  }
  if (response.locals.organization?.role === "ADMIN" && current.role === "ADMIN") {
    throw new AppError(403, "ROLE_NOT_ALLOWED", "Only an owner can change an admin role.");
  }
  const member = await getPrismaClient().organizationMember.update({
    where: { id: current.id },
    data: { role: parsed.data.role },
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  response.json({ member });
});

organizationStaffRouter.delete("/:memberId", requireAuth, requireSameOrigin, requireOrganizationPermission("manageStaff"), async (request, response) => {
  const memberId = uuidSchema.safeParse(request.params.memberId);
  if (!memberId.success) throw new AppError(400, "INVALID_REQUEST", "Staff member ID is invalid.");
  const member = await getPrismaClient().organizationMember.findFirst({
    where: { id: memberId.data, organizationId: organizationId(request) },
    select: { id: true, role: true },
  });
  if (!member) throw new AppError(404, "STAFF_MEMBER_NOT_FOUND", "Staff member not found.");
  if (member.role === "OWNER") {
    if (response.locals.organization?.role === "ADMIN") throw new AppError(403, "ROLE_NOT_ALLOWED", "Only the owner can manage owner access.");
    throw new AppError(409, "OWNER_ROLE_PROTECTED", "The organization owner cannot be removed from staff management.");
  }
  if (response.locals.organization?.role === "ADMIN" && member.role === "ADMIN") {
    throw new AppError(403, "ROLE_NOT_ALLOWED", "Only an owner can remove an admin.");
  }
  await getPrismaClient().organizationMember.delete({ where: { id: member.id } });
  response.status(204).end();
});
