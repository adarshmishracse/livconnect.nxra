export type PanelKey = 'founder' | 'owner' | 'librarian' | 'student';

export const FOUNDER_ROLES = ['super_admin'] as const;
export const OWNER_ROLES = ['library_owner', 'library_admin'] as const;
export const LIBRARIAN_ROLES = ['librarian', 'branch_manager', 'staff'] as const;
export const STUDENT_ROLES = ['member'] as const;

export function panelForRole(role?: string | null): PanelKey | null {
  if (!role) return null;
  if ((FOUNDER_ROLES as readonly string[]).includes(role)) return 'founder';
  if ((OWNER_ROLES as readonly string[]).includes(role)) return 'owner';
  if ((LIBRARIAN_ROLES as readonly string[]).includes(role)) return 'librarian';
  if ((STUDENT_ROLES as readonly string[]).includes(role)) return 'student';
  return null;
}

export const PANEL_HOME: Record<PanelKey, string> = {
  founder: '/founder/dashboard',
  owner: '/owner/dashboard',
  librarian: '/librarian/dashboard',
  student: '/student/home',
};

export function homeForRole(role?: string | null): string {
  const panel = panelForRole(role);
  return panel ? PANEL_HOME[panel] : '/';
}

export const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Founder', library_owner: 'Owner', library_admin: 'Owner',
  librarian: 'Librarian', branch_manager: 'Librarian', staff: 'Librarian', member: 'Student',
};

export const PANEL_LABEL: Record<PanelKey, string> = {
  founder: 'Founder Panel', owner: 'Owner Panel', librarian: 'Librarian Panel', student: 'Student',
};
