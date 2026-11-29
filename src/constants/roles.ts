import type { UserRole } from '../types/auth.types';

export interface RoleDefinition {
  label: string;
  description: string;
  permissions: Permission[];
}

export type Permission =
  | 'manage_organization'
  | 'manage_libraries'
  | 'manage_branches'
  | 'manage_shifts'
  | 'manage_seats'
  | 'manage_members'
  | 'manage_memberships'
  | 'manage_attendance'
  | 'manage_staff'
  | 'manage_payments'
  | 'manage_reports'
  | 'manage_settings'
  | 'manage_notifications'
  | 'view_reports'
  | 'view_members'
  | 'view_attendance'
  | 'view_payments'
  | 'checkin_members'
  | 'collect_payments';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [
    'manage_organization', 'manage_libraries', 'manage_branches',
    'manage_shifts', 'manage_seats', 'manage_members', 'manage_memberships',
    'manage_attendance', 'manage_staff', 'manage_payments',
    'manage_reports', 'manage_settings', 'manage_notifications',
    'view_reports', 'view_members', 'view_attendance', 'view_payments',
    'checkin_members', 'collect_payments',
  ],
  library_owner: [
    'manage_libraries', 'manage_branches', 'manage_shifts', 'manage_seats',
    'manage_members', 'manage_memberships', 'manage_attendance',
    'manage_staff', 'manage_payments', 'manage_reports', 'manage_settings',
    'manage_notifications', 'view_reports', 'view_members', 'view_attendance',
    'view_payments', 'checkin_members', 'collect_payments',
  ],
  library_admin: [
    'manage_branches', 'manage_shifts', 'manage_seats',
    'manage_members', 'manage_memberships', 'manage_attendance',
    'manage_staff', 'manage_payments', 'manage_reports', 'manage_settings',
    'view_reports', 'view_members', 'view_attendance', 'view_payments',
    'checkin_members', 'collect_payments',
  ],
  branch_manager: [
    'manage_shifts', 'manage_seats', 'manage_members', 'manage_memberships',
    'manage_attendance', 'manage_payments', 'manage_reports',
    'view_reports', 'view_members', 'view_attendance', 'view_payments',
    'checkin_members', 'collect_payments',
  ],
  librarian: [
    'manage_members', 'manage_memberships', 'manage_attendance',
    'manage_payments', 'view_reports', 'view_members', 'view_attendance',
    'view_payments', 'checkin_members', 'collect_payments',
  ],
  staff: [
    'view_members', 'view_attendance', 'checkin_members',
    'collect_payments',
  ],
  member: [],
};

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  super_admin: {
    label: 'Super Admin',
    description: 'Full system access',
    permissions: ROLE_PERMISSIONS.super_admin,
  },
  library_owner: {
    label: 'Library Owner',
    description: 'Owns and manages the library',
    permissions: ROLE_PERMISSIONS.library_owner,
  },
  library_admin: {
    label: 'Library Admin',
    description: 'Administers the library operations',
    permissions: ROLE_PERMISSIONS.library_admin,
  },
  branch_manager: {
    label: 'Branch Manager',
    description: 'Manages a specific branch',
    permissions: ROLE_PERMISSIONS.branch_manager,
  },
  librarian: {
    label: 'Librarian',
    description: 'Day-to-day library operations',
    permissions: ROLE_PERMISSIONS.librarian,
  },
  staff: {
    label: 'Staff',
    description: 'Operational staff member',
    permissions: ROLE_PERMISSIONS.staff,
  },
  member: {
    label: 'Member',
    description: 'Library member / student',
    permissions: ROLE_PERMISSIONS.member,
  },
};

export const ADMIN_ROLES: UserRole[] = ['super_admin', 'library_owner', 'library_admin'];
export const MANAGEMENT_ROLES: UserRole[] = [...ADMIN_ROLES, 'branch_manager'];
export const STAFF_ROLES: UserRole[] = [...MANAGEMENT_ROLES, 'librarian', 'staff'];

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isAdminRole(role: UserRole): boolean {
  return ADMIN_ROLES.includes(role);
}

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}
