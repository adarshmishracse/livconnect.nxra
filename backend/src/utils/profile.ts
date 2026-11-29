import { query } from '../db/pool';
import { NotFoundError } from './errors';

const OWNER = ['library_owner', 'library_admin'];
const LIBRARIAN = ['librarian', 'branch_manager', 'staff'];

export function panelForRole(role: string): 'founder' | 'owner' | 'librarian' | 'student' {
  if (role === 'super_admin') return 'founder';
  if (OWNER.includes(role)) return 'owner';
  if (LIBRARIAN.includes(role)) return 'librarian';
  return 'student';
}

/** The signed-in user's profile as returned by /me, /auth/login and /auth/register (no password hash). */
export async function meProfile(profileId: string) {
  const { rows } = await query(
    `SELECT p.id, p.full_name, p.email, p.phone, p.role, p.organization_id, p.avatar_url, p.date_of_birth::text AS date_of_birth,
            p.student_code, COALESCE(p.education, p.education_level) AS education, p.school_college, p.course,
            p.emergency_contact_name, p.emergency_contact_phone, p.phone_verified, p.email_verified, p.notification_prefs,
            p.is_active, p.last_login_at, p.created_at, o.name AS organization_name
     FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id
     WHERE p.id = $1`,
    [profileId]
  );
  const p = rows[0];
  if (!p) throw new NotFoundError('Profile');
  let library_ids: string[] = [];
  if (OWNER.includes(p.role) && p.organization_id) {
    const r = await query('SELECT id FROM libraries WHERE organization_id = $1 ORDER BY created_at', [p.organization_id]);
    library_ids = r.rows.map(x => x.id);
  } else if (LIBRARIAN.includes(p.role)) {
    const r = await query(
      `SELECT DISTINCT s.library_id, l.created_at FROM staff_members s JOIN libraries l ON l.id = s.library_id
       WHERE s.profile_id = $1 AND s.is_active ORDER BY l.created_at`, [p.id]);
    library_ids = r.rows.map(x => x.library_id);
  }
  return { ...p, panel: panelForRole(p.role), is_owner: OWNER.includes(p.role), is_founder: p.role === 'super_admin', library_ids };
}
