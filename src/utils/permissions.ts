import type { UserRole } from '../types/auth.types';
import type { Permission } from '../constants/roles';
import { ROLE_PERMISSIONS } from '../constants/roles';

export function can(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAny(role: UserRole | undefined | null, permissions: Permission[]): boolean {
  if (!role) return false;
  return permissions.some((p) => can(role, p));
}

export function canAll(role: UserRole | undefined | null, permissions: Permission[]): boolean {
  if (!role) return false;
  return permissions.every((p) => can(role, p));
}

export function isAtLeast(role: UserRole | undefined | null, minRole: UserRole): boolean {
  if (!role) return false;
  const hierarchy: Record<UserRole, number> = {
    super_admin: 7,
    library_owner: 6,
    library_admin: 5,
    branch_manager: 4,
    librarian: 3,
    staff: 2,
    member: 1,
  };
  return (hierarchy[role] ?? 0) >= (hierarchy[minRole] ?? 0);
}

export function isAdmin(role: UserRole | undefined | null): boolean {
  if (!role) return false;
  return ['super_admin', 'library_owner', 'library_admin'].includes(role);
}

export function isStaff(role: UserRole | undefined | null): boolean {
  if (!role) return false;
  return ['super_admin', 'library_owner', 'library_admin', 'branch_manager', 'librarian', 'staff'].includes(role);
}

export function isMember(role: UserRole | undefined | null): boolean {
  return role === 'member';
}

// Named convenience helpers (used by tests and screens)
export const canManageMembers = (role: UserRole | null | undefined) =>
  can(role, 'manage_members');

export const canManageShifts = (role: UserRole | null | undefined) =>
  can(role, 'manage_shifts');

export const canCollectPayments = (role: UserRole | null | undefined) =>
  can(role, 'collect_payments');

export const canViewReports = (role: UserRole | null | undefined) =>
  can(role, 'view_reports');

export const canManageSeats = (role: UserRole | null | undefined) =>
  can(role, 'manage_seats');

export const canCheckinMembers = (role: UserRole | null | undefined) =>
  can(role, 'checkin_members');
