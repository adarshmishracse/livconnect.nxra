// V3 role → panel mapping (spec-v3 "ROUTE PATHS"). F1's `src/components/common` exports the canonical homeForRole;
// this copy stays in sync for files that still import it from here.
export const FOUNDER_ROLES = ['super_admin'] as const;
export const OWNER_ROLES = ['library_owner', 'library_admin'] as const;
export const MANAGER_ROLES = ['librarian', 'branch_manager', 'staff'] as const;

export const isFounderRole = (role?: string | null) => !!role && (FOUNDER_ROLES as readonly string[]).includes(role);
export const isOwnerRole = (role?: string | null) => !!role && (OWNER_ROLES as readonly string[]).includes(role);
export const isManagerRole = (role?: string | null) => !!role && (MANAGER_ROLES as readonly string[]).includes(role);
export const isStudentRole = (role?: string | null) => role === 'member';

export const FOUNDER_HOME = '/founder/dashboard';
export const OWNER_HOME = '/owner/dashboard';
export const MANAGER_HOME = '/librarian/dashboard';
export const STUDENT_HOME = '/student/home';

export function homeForRole(role?: string | null): string {
  if (isStudentRole(role)) return STUDENT_HOME;
  if (isFounderRole(role)) return FOUNDER_HOME;
  if (isOwnerRole(role)) return OWNER_HOME;
  if (isManagerRole(role)) return MANAGER_HOME;
  return '/';
}

export const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Founder', library_owner: 'Owner', library_admin: 'Owner',
  branch_manager: 'Librarian', librarian: 'Librarian', staff: 'Librarian', member: 'Student',
};
