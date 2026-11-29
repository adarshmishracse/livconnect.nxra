import { query } from '../db/pool';
import { logger } from './logger';

/**
 * Turns due announcements (starts_at <= now, not yet delivered, not expired) into in-app notification
 * rows for their audience. Called on notification reads and announcement writes, so scheduled
 * announcements go out the first time anyone looks after their start time. In-app only.
 */
export async function deliverDueAnnouncements(): Promise<number> {
  try {
    const { rows: due } = await query(
      `UPDATE announcements SET delivered_at = NOW()
       WHERE delivered_at IS NULL AND starts_at <= NOW() AND (expires_at IS NULL OR expires_at > NOW())
       RETURNING *`
    );
    let total = 0;
    for (const a of due) total += await deliverOne(a);
    return total;
  } catch (err) {
    logger.error('Announcement delivery failed', { err: (err as Error).message });
    return 0;
  }
}

async function deliverOne(a: any): Promise<number> {
  const recipients = new Map<string, { org: string | null; member: string | null }>();
  const libraryFilter = a.library_ids && a.library_ids.length ? a.library_ids : null;

  const wantStudents = ['students', 'both', 'everyone'].includes(a.audience);
  const wantLibrarians = ['librarians', 'both', 'everyone'].includes(a.audience);
  const wantOwners = ['owners', 'everyone'].includes(a.audience);

  if (wantStudents) {
    if (a.student_profile_ids && a.student_profile_ids.length) {
      const { rows } = await query(
        `SELECT DISTINCT ON (p.id) p.id, m.organization_id, m.id AS member_id FROM profiles p
         LEFT JOIN members m ON m.profile_id = p.id AND ($1::uuid IS NULL OR m.organization_id = $1)
         WHERE p.id = ANY($2::uuid[]) AND p.is_active`,
        [a.organization_id, a.student_profile_ids]
      );
      rows.forEach(r => recipients.set(r.id, { org: r.organization_id ?? a.organization_id, member: r.member_id }));
    } else {
      const { rows } = await query(
        `SELECT DISTINCT ON (m.profile_id) m.profile_id, m.organization_id, m.id AS member_id
         FROM members m
         JOIN memberships ms ON ms.member_id = m.id AND ms.status IN ('active', 'pending') AND ms.end_date >= CURRENT_DATE
         WHERE m.profile_id IS NOT NULL AND m.deleted_at IS NULL
           AND ($1::uuid IS NULL OR m.organization_id = $1)
           AND ($2::uuid[] IS NULL OR m.library_id = ANY($2::uuid[]))
           AND ($3::uuid IS NULL OR ms.shift_template_id = $3)`,
        [a.organization_id, libraryFilter, a.shift_id]
      );
      rows.forEach(r => recipients.set(r.profile_id, { org: r.organization_id, member: r.member_id }));
    }
  }
  if (wantLibrarians) {
    const { rows } = await query(
      `SELECT DISTINCT s.profile_id, s.organization_id FROM staff_members s
       WHERE s.is_active AND s.profile_id IS NOT NULL
         AND ($1::uuid IS NULL OR s.organization_id = $1)
         AND ($2::uuid[] IS NULL OR s.library_id = ANY($2::uuid[]))`,
      [a.organization_id, libraryFilter]
    );
    rows.forEach(r => recipients.set(r.profile_id, { org: r.organization_id, member: null }));
  }
  if (wantOwners) {
    const { rows } = await query(
      `SELECT id, organization_id FROM profiles WHERE role IN ('library_owner','library_admin') AND is_active
         AND ($1::uuid IS NULL OR organization_id = $1)`, [a.organization_id]);
    rows.forEach(r => recipients.set(r.id, { org: r.organization_id, member: null }));
  }

  recipients.delete(a.created_by);
  if (!recipients.size) return 0;
  const ids = [...recipients.keys()];
  const data = JSON.stringify({ kind: 'announcement', announcement_id: a.id, sender_role: a.created_by_role });
  await query(
    `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via, announcement_id)
     SELECT (x.o)::uuid, x.p, (x.m)::uuid, 'announcement', $4, $5, $6::jsonb, ARRAY['in_app'], $7
     FROM unnest($1::uuid[], $2::text[], $3::text[]) AS x(p, o, m)`,
    [ids, ids.map(i => recipients.get(i)!.org), ids.map(i => recipients.get(i)!.member), a.title, a.message, data, a.id]
  );
  return ids.length;
}
