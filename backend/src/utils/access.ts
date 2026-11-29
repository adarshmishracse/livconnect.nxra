import crypto from 'crypto';
import { PoolClient } from 'pg';
import { query } from '../db/pool';
import { AuthUser } from '../middleware/auth.middleware';
import { ForbiddenError, NotFoundError } from './errors';

export const OWNER_ROLES = ['super_admin', 'library_owner', 'library_admin'];
export const LIBRARIAN_ROLES = ['branch_manager', 'librarian', 'staff'];
export const MANAGER_PANEL_ROLES = [...OWNER_ROLES, ...LIBRARIAN_ROLES];

export const isOwner = (role: string) => OWNER_ROLES.includes(role);

export interface LibraryContext {
  id: string;
  name: string;
  address: string;
  organization_id: string;
  branch_id: string;
  latitude: number | null;
  longitude: number | null;
  attendance_radius_m: number;
  opens_at: string | null;
  closes_at: string | null;
}

const LIBRARY_SELECT = `
  SELECT l.id, l.name, l.address, l.organization_id, l.latitude, l.longitude, l.attendance_radius_m,
         to_char(l.opens_at, 'HH24:MI') AS opens_at, to_char(l.closes_at, 'HH24:MI') AS closes_at,
         (SELECT b.id FROM library_branches b WHERE b.library_id = l.id
          ORDER BY b.is_main_branch DESC, b.created_at LIMIT 1) AS branch_id
  FROM libraries l`;

/** Library ids the caller may operate as librarian/manager. Owners: every library of their organization. */
export async function manageableLibraryIds(user: AuthUser): Promise<string[]> {
  if (isOwner(user.role)) {
    const { rows } = await query('SELECT id FROM libraries WHERE organization_id = $1 ORDER BY created_at', [user.organization_id]);
    return rows.map(r => r.id);
  }
  const { rows } = await query(
    `SELECT DISTINCT s.library_id, l.created_at FROM staff_members s JOIN libraries l ON l.id = s.library_id
     WHERE s.profile_id = $1 AND s.is_active AND l.organization_id = $2 ORDER BY l.created_at`,
    [user.id, user.organization_id]
  );
  return rows.map(r => r.library_id);
}

/**
 * Resolves the library a manager-panel request acts on. A librarian may only act on a library they are
 * assigned to (403 otherwise); an owner on any library of their organization (404 for other orgs).
 * With no id given, the first manageable library is used.
 */
export async function resolveManagedLibrary(user: AuthUser, libraryId?: unknown): Promise<LibraryContext> {
  const allowed = await manageableLibraryIds(user);
  const requested = typeof libraryId === 'string' && libraryId ? libraryId : undefined;
  if (requested && !allowed.includes(requested)) {
    if (isOwner(user.role)) throw new NotFoundError('Library');
    throw new ForbiddenError('You are not assigned to this library');
  }
  const id = requested ?? allowed[0];
  if (!id) throw new NotFoundError('Library');
  const lib = await loadLibrary(id);
  if (!lib) throw new NotFoundError('Library');
  return lib;
}

export async function loadLibrary(id: string): Promise<LibraryContext | null> {
  const { rows } = await query(`${LIBRARY_SELECT} WHERE l.id = $1`, [id]);
  return (rows[0] as LibraryContext) ?? null;
}

export const FOUNDER_ROLES = ['super_admin'];
export const OWNER_PANEL_ROLES = ['library_owner', 'library_admin'];
export const LIBRARIAN_PANEL_ROLES = ['librarian', 'branch_manager', 'staff'];

/** Library ids a librarian-panel user is actively assigned to (via staff_members). */
export async function librarianLibraryIds(user: AuthUser): Promise<string[]> {
  const { rows } = await query(
    `SELECT DISTINCT s.library_id, l.created_at FROM staff_members s JOIN libraries l ON l.id = s.library_id
     WHERE s.profile_id = $1 AND s.is_active ORDER BY l.created_at`,
    [user.id]
  );
  return rows.map(r => r.library_id);
}

/**
 * Throws unless the caller may work on this library: founders always; owners for libraries of their
 * organization (404 otherwise, so other orgs' ids don't leak); librarians only for assigned libraries (403).
 */
export async function assertLibraryAccess(user: AuthUser, libraryId: string): Promise<LibraryContext> {
  const lib = await loadLibrary(libraryId).catch(() => null);
  if (!lib) throw new NotFoundError('Library');
  if (FOUNDER_ROLES.includes(user.role)) return lib;
  if (OWNER_PANEL_ROLES.includes(user.role)) {
    if (lib.organization_id !== user.organization_id) throw new NotFoundError('Library');
    return lib;
  }
  if (LIBRARIAN_PANEL_ROLES.includes(user.role)) {
    const ids = await librarianLibraryIds(user);
    if (!ids.includes(libraryId)) throw new ForbiddenError('You are not assigned to this library');
    return lib;
  }
  throw new ForbiddenError();
}

/** Owner-only: a library of the caller's organization. */
export async function ownerLibrary(user: AuthUser, libraryId: string): Promise<LibraryContext> {
  const { rows } = await query(`${LIBRARY_SELECT} WHERE l.id = $1 AND l.organization_id = $2`, [libraryId, user.organization_id]);
  if (!rows[0]) throw new NotFoundError('Library');
  return rows[0] as LibraryContext;
}

/** Great-circle distance in metres. */
export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function newJoinCode(): string {
  // No 0/O/1/I so codes typed by hand aren't ambiguous.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  return Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
}

export const joinPayload = (code: string) => `libconnect:join:${code}`;

/** Active join code for a library, creating one if none exists. */
export async function activeJoinCode(db: Pick<PoolClient, 'query'> | null, libraryId: string, orgId: string, createdBy: string | null) {
  const run = (text: string, params: any[]) => (db ? db.query(text, params) : query(text, params));
  const { rows } = await run('SELECT code, created_at FROM library_join_codes WHERE library_id = $1 AND is_active', [libraryId]);
  if (rows[0]) return rows[0] as { code: string; created_at: string };
  const { rows: created } = await run(
    `INSERT INTO library_join_codes (organization_id, library_id, code, created_by) VALUES ($1, $2, $3, $4)
     ON CONFLICT DO NOTHING RETURNING code, created_at`,
    [orgId, libraryId, newJoinCode(), createdBy]
  );
  if (created[0]) return created[0] as { code: string; created_at: string };
  const again = await run('SELECT code, created_at FROM library_join_codes WHERE library_id = $1 AND is_active', [libraryId]);
  return again.rows[0] as { code: string; created_at: string };
}

/**
 * Per-shift availability for a branch on a date. A seat is taken in a shift when an active allocation
 * for that shift covers the date. Capacity (if set) also caps how many members a shift can hold.
 */
export async function shiftAvailability(branchId: string, onDate: string) {
  const { rows } = await query(
    `SELECT st.id, st.name, to_char(st.start_time, 'HH24:MI') AS start_time, to_char(st.end_time, 'HH24:MI') AS end_time,
            COALESCE(st.base_fee, 0)::float AS price, st.capacity, st.is_active, st.is_overnight,
            (SELECT COUNT(*) FROM seats s WHERE s.branch_id = st.branch_id AND s.is_active)::int AS seats_total,
            (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa
              WHERE sa.shift_template_id = st.id AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS taken
     FROM shift_templates st
     WHERE st.branch_id = $1
     ORDER BY st.start_time, st.name`,
    [branchId, onDate]
  );
  return rows.map(r => {
    const bySeats = Math.max(0, r.seats_total - r.taken);
    const byCapacity = r.capacity > 0 ? Math.max(0, r.capacity - r.taken) : bySeats;
    return {
      id: r.id as string, name: r.name as string, start_time: r.start_time as string, end_time: r.end_time as string,
      price: r.price as number, capacity: r.capacity as number, is_active: r.is_active as boolean,
      is_overnight: r.is_overnight as boolean, students: r.taken as number,
      available_seats: Math.min(bySeats, byCapacity),
    };
  });
}

/** In-app notification only; this backend never sends SMS, email, WhatsApp or push. */
export async function notify(
  db: Pick<PoolClient, 'query'> | null,
  n: { organization_id: string | null; recipient_id: string | null; member_id: string | null; title: string; body: string; data?: object; type?: string }
) {
  const sql = `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via)
               VALUES ($1, $2, $3, $4, $5, $6, $7, ARRAY['in_app'])`;
  const params = [n.organization_id, n.recipient_id, n.member_id, n.type ?? 'announcement', n.title, n.body, JSON.stringify(n.data ?? {})];
  return db ? db.query(sql, params) : query(sql, params);
}
