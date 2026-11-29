import { AppError } from './errors';

export const ADMIN_ROLES = ['super_admin', 'library_owner', 'library_admin'];
export const MANAGER_ROLES = [...ADMIN_ROLES, 'branch_manager'];
export const STAFF_ROLES = [...MANAGER_ROLES, 'librarian', 'staff'];

const ROLE_RANK: Record<string, number> = {
  member: 1, staff: 2, librarian: 3, branch_manager: 4, library_admin: 5, library_owner: 6, super_admin: 7,
};

export function isRoleBelow(role: string, callerRole: string): boolean {
  return (ROLE_RANK[role] ?? 99) < (ROLE_RANK[callerRole] ?? 0);
}

export function paging(q: any, defaultLimit = 20) {
  const p = Math.max(1, parseInt(q.page) || 1);
  const l = Math.min(200, Math.max(1, parseInt(q.limit) || defaultLimit));
  return { p, l, offset: (p - 1) * l };
}

/** Builds `col=$n, ...` from whitelisted body fields; params start after `offset` existing params. */
export function buildUpdate(body: any, allowed: string[], offset: number) {
  const cols = allowed.filter(k => body?.[k] !== undefined);
  if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
  return {
    set: cols.map((k, i) => `${k}=$${i + offset + 1}`).join(', '),
    values: cols.map(k => body[k]),
  };
}

export const today = () => new Date().toISOString().split('T')[0]!;
