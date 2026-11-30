export const organizationPermissions = {
  view: ["OWNER", "ADMIN", "FLEET_MANAGER", "BOOKING_AGENT"],
  manageSettings: ["OWNER"],
  manageStaff: ["OWNER", "ADMIN"],
  manageVehicles: ["OWNER", "ADMIN", "FLEET_MANAGER"],
  manageBookings: ["OWNER", "ADMIN", "BOOKING_AGENT"],
} as const;

export type OrganizationRole = (typeof organizationPermissions.view)[number];
export type OrganizationPermission = keyof typeof organizationPermissions;

export function roleCan(
  role: OrganizationRole,
  permission: OrganizationPermission,
): boolean {
  return organizationPermissions[permission].some(
    (allowedRole) => allowedRole === role,
  );
}
