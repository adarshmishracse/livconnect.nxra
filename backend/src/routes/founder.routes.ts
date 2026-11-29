import { Router, Request } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/pool';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { sendSuccess, sendPaginated } from '../utils/response';
import { AppError, ForbiddenError, NotFoundError } from '../utils/errors';
import { logActivity } from '../utils/audit';
import { paging } from '../utils/sql';
import { panelForRole } from '../utils/profile';
import { deliverDueAnnouncements } from '../utils/announcements';
import { istNow } from '../utils/time';

// Founder panel: platform-wide (cross-organization) control for the founder and co-founder accounts.
const router = Router();
router.use(authenticate, requireRole('super_admin'));

const COLLECTED = `CASE WHEN pt.transaction_type = 'refund' THEN -pt.amount ELSE pt.net_amount END`;
const today = () => istNow().date;

router.get('/dashboard', async (_req, res, next) => {
  try {
    const t = today(); const monthStart = `${t.slice(0, 7)}-01`;
    const [counts, money, growth, recent] = await Promise.all([
      query(`SELECT
          (SELECT COUNT(*) FROM organizations)::int AS organizations,
          (SELECT COUNT(*) FROM profiles WHERE role IN ('library_owner','library_admin') AND deleted_at IS NULL)::int AS owners,
          (SELECT COUNT(*) FROM libraries)::int AS libraries,
          (SELECT COUNT(*) FROM libraries WHERE status::text = 'active')::int AS active_libraries,
          (SELECT COUNT(*) FROM profiles WHERE role IN ('librarian','branch_manager','staff') AND deleted_at IS NULL)::int AS librarians,
          (SELECT COUNT(*) FROM profiles WHERE role = 'member' AND deleted_at IS NULL)::int AS students,
          (SELECT COUNT(*) FROM memberships WHERE status = 'active' AND $1::date BETWEEN start_date AND end_date)::int AS active_memberships,
          (SELECT COUNT(*) FROM profiles WHERE NOT is_active AND deleted_at IS NULL)::int AS deactivated_accounts,
          (SELECT COUNT(*) FROM support_requests WHERE status = 'open')::int AS open_support`, [t]),
      query(`SELECT COALESCE(SUM(${COLLECTED}) FILTER (WHERE (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= $1::date),0)::float AS month,
                    COALESCE(SUM(${COLLECTED}),0)::float AS all_time
             FROM payment_transactions pt WHERE pt.status = 'completed'`, [monthStart]),
      query(`SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') AS month,
                    COUNT(*) FILTER (WHERE role = 'member')::int AS students,
                    COUNT(*) FILTER (WHERE role IN ('library_owner','library_admin'))::int AS owners,
                    COUNT(*) FILTER (WHERE role IN ('librarian','branch_manager','staff'))::int AS librarians
             FROM profiles WHERE created_at >= date_trunc('month', NOW()) - INTERVAL '5 months' GROUP BY 1 ORDER BY 1`),
      query(`SELECT p.id, p.full_name, p.phone, p.role, p.created_at, o.name AS organization_name
             FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC LIMIT 10`),
    ]);
    const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(`${monthStart}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - (5 - i)); return d.toISOString().slice(0, 7); });
    const byMonth = new Map(growth.rows.map((r: any) => [r.month, r]));
    return sendSuccess(res, {
      counts: counts.rows[0],
      collections: { month: money.rows[0].month, all_time: money.rows[0].all_time },
      growth: months.map(m => ({ month: m, students: (byMonth.get(m) as any)?.students ?? 0, owners: (byMonth.get(m) as any)?.owners ?? 0, librarians: (byMonth.get(m) as any)?.librarians ?? 0 })),
      recent_signups: recent.rows.map((r: any) => ({ ...r, panel: panelForRole(r.role) })),
    });
  } catch (err) { next(err); }
});

const USER_SELECT = `
  SELECT p.id, p.full_name, p.phone, p.email, p.role, p.avatar_url, p.student_code, p.is_active, p.deleted_at, p.last_login_at, p.created_at,
         p.organization_id, o.name AS organization_name, o.status::text AS organization_status
  FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id`;

const ROLE_GROUPS: Record<string, string[]> = {
  founder: ['super_admin'], owner: ['library_owner', 'library_admin'], librarian: ['librarian', 'branch_manager', 'staff'], student: ['member'],
};

router.get('/users', async (req, res, next) => {
  try {
    const q = req.query; const { p, l, offset } = paging(q, 30);
    const roles = typeof q.role === 'string' && q.role ? (ROLE_GROUPS[q.role] ?? [q.role]) : null;
    const status = q.status === 'active' ? 'active' : q.status === 'inactive' ? 'inactive' : q.status === 'deleted' ? 'deleted' : null;
    const search = typeof q.search === 'string' ? q.search.trim() : '';
    const where = `($1::text[] IS NULL OR p.role::text = ANY($1))
      AND ($2 = '' OR p.full_name ILIKE '%'||$2||'%' OR p.phone LIKE '%'||$2||'%' OR p.email ILIKE '%'||$2||'%' OR p.student_code ILIKE '%'||$2||'%' OR o.name ILIKE '%'||$2||'%')
      AND (CASE $3::text WHEN 'active' THEN p.is_active AND p.deleted_at IS NULL WHEN 'inactive' THEN NOT p.is_active AND p.deleted_at IS NULL
                         WHEN 'deleted' THEN p.deleted_at IS NOT NULL ELSE p.deleted_at IS NULL END)`;
    const [{ rows }, { rows: cnt }] = await Promise.all([
      query(`${USER_SELECT} WHERE ${where} ORDER BY p.created_at DESC LIMIT $4 OFFSET $5`, [roles, search, status, l, offset]),
      query(`SELECT COUNT(*)::int AS n FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id WHERE ${where}`, [roles, search, status]),
    ]);
    return sendPaginated(res, rows.map((r: any) => ({ ...r, panel: panelForRole(r.role) })), cnt[0].n, p, l);
  } catch (err) { next(err); }
});

async function loadUser(id: string) {
  const { rows } = await query(`${USER_SELECT} WHERE p.id = $1`, [id]);
  if (!rows[0]) throw new NotFoundError('User');
  return { ...rows[0], panel: panelForRole(rows[0].role) };
}

router.get('/users/:id', async (req, res, next) => {
  try {
    const u = await loadUser(req.params.id!);
    const [libraries, memberships, sessions, activity] = await Promise.all([
      u.organization_id && u.panel === 'owner'
        ? query(`SELECT id, name, city, status::text AS status FROM libraries WHERE organization_id = $1 ORDER BY created_at`, [u.organization_id])
        : u.panel === 'librarian'
          ? query(`SELECT l.id, l.name, l.city, l.status::text AS status FROM staff_members sm JOIN libraries l ON l.id = sm.library_id WHERE sm.profile_id = $1`, [u.id])
          : Promise.resolve({ rows: [] as any[] }),
      u.panel === 'student'
        ? query(`SELECT ms.membership_no, l.name AS library_name, ms.start_date::text AS start_date, ms.end_date::text AS end_date, ms.status::text AS status
                 FROM memberships ms JOIN members m ON m.id = ms.member_id JOIN libraries l ON l.id = m.library_id WHERE m.profile_id = $1 ORDER BY ms.start_date DESC`, [u.id])
        : Promise.resolve({ rows: [] as any[] }),
      query(`SELECT id, device, ip, created_at, last_seen_at, revoked_at FROM user_sessions WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 10`, [u.id]),
      query(`SELECT action, resource_type, created_at FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [u.id]),
    ]);
    return sendSuccess(res, { ...u, libraries: libraries.rows, memberships: memberships.rows, sessions: sessions.rows, recent_activity: activity.rows });
  } catch (err) { next(err); }
});

function guardSelf(req: Request, id: string) {
  if (id === req.user!.id) throw new ForbiddenError('You cannot change your own founder account here');
}

router.patch('/users/:id', async (req, res, next) => {
  try {
    guardSelf(req, req.params.id!);
    const before = await loadUser(req.params.id!);
    if (before.deleted_at) throw new AppError('This account was deleted', 409, 'CONFLICT');
    const { is_active } = z.object({ is_active: z.boolean() }).parse(req.body);
    await query('UPDATE profiles SET is_active = $2, updated_at = NOW() WHERE id = $1', [before.id, is_active]);
    if (!is_active) await query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL', [before.id]);
    await query('UPDATE staff_members SET is_active = $2 WHERE profile_id = $1', [before.id, is_active]);
    await logActivity(req, { action: is_active ? 'founder.user_activated' : 'founder.user_deactivated', resourceType: 'profile', resourceId: before.id,
      organizationId: before.organization_id, oldValues: { is_active: before.is_active }, newValues: { is_active, full_name: before.full_name } });
    return sendSuccess(res, await loadUser(before.id), is_active ? 'Account activated' : 'Account deactivated');
  } catch (err) { next(err); }
});

// Soft delete: the account can never log in again, but payments, attendance and other records it is
// linked to are preserved (a hard delete would orphan financial history).
router.delete('/users/:id', async (req, res, next) => {
  try {
    guardSelf(req, req.params.id!);
    const before = await loadUser(req.params.id!);
    if (before.deleted_at) return sendSuccess(res, before, 'Already deleted');
    await query(`UPDATE profiles SET is_active = false, deleted_at = NOW(), updated_at = NOW() WHERE id = $1`, [before.id]);
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL', [before.id]);
    await query('UPDATE staff_members SET is_active = false WHERE profile_id = $1', [before.id]);
    await logActivity(req, { action: 'founder.user_deleted', resourceType: 'profile', resourceId: before.id, organizationId: before.organization_id,
      oldValues: { full_name: before.full_name, phone: before.phone, role: before.role } });
    return sendSuccess(res, await loadUser(before.id), 'Account deleted');
  } catch (err) { next(err); }
});

router.post('/users/:id/reset-password', async (req, res, next) => {
  try {
    const u = await loadUser(req.params.id!);
    const { new_password } = z.object({ new_password: z.string().min(8).max(200) }).parse(req.body);
    await query('UPDATE profiles SET password_hash = $2, updated_at = NOW() WHERE id = $1', [u.id, await bcrypt.hash(new_password, 12)]);
    if (u.id !== req.user!.id) await query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL', [u.id]);
    await logActivity(req, { action: 'founder.password_reset', resourceType: 'profile', resourceId: u.id, organizationId: u.organization_id });
    return sendSuccess(res, { reset: true, login: { identifier: u.phone, password: new_password } }, 'Password reset');
  } catch (err) { next(err); }
});

router.get('/organizations', async (_req, res, next) => {
  try {
    const t = today(); const monthStart = `${t.slice(0, 7)}-01`;
    const { rows } = await query(
      `SELECT o.id, o.name, o.status::text AS status, o.created_at, (o.status::text = 'active') AS is_active,
              (SELECT json_agg(json_build_object('id', p.id, 'full_name', p.full_name, 'phone', p.phone)) FROM profiles p
                 WHERE p.organization_id = o.id AND p.role = 'library_owner') AS owners,
              (SELECT COUNT(*) FROM libraries l WHERE l.organization_id = o.id)::int AS libraries,
              (SELECT COUNT(*) FROM members m WHERE m.organization_id = o.id AND m.deleted_at IS NULL)::int AS students,
              (SELECT COUNT(*) FROM staff_members s WHERE s.organization_id = o.id AND s.is_active)::int AS librarians,
              (SELECT COALESCE(SUM(${COLLECTED}),0)::float FROM payment_transactions pt WHERE pt.organization_id = o.id AND pt.status = 'completed'
                 AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= $1::date) AS collections_month
       FROM organizations o ORDER BY o.created_at DESC`, [monthStart]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.patch('/organizations/:id', async (req, res, next) => {
  try {
    const { is_active } = z.object({ is_active: z.boolean() }).parse(req.body);
    const { rows: ex } = await query('SELECT id, name, status::text AS status FROM organizations WHERE id = $1', [req.params.id]);
    if (!ex[0]) throw new NotFoundError('Organization');
    // A suspended business blocks its owners' and librarians' logins (checked at sign-in and on every request).
    await query(`UPDATE organizations SET status = $2, updated_at = NOW() WHERE id = $1`, [req.params.id, is_active ? 'active' : 'suspended']);
    if (!is_active) {
      await query(`UPDATE user_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND profile_id IN (SELECT id FROM profiles WHERE organization_id = $1)`, [req.params.id]);
    }
    await logActivity(req, { action: is_active ? 'founder.organization_activated' : 'founder.organization_suspended', resourceType: 'organization',
      resourceId: req.params.id, organizationId: req.params.id, oldValues: { status: ex[0].status }, newValues: { status: is_active ? 'active' : 'suspended', name: ex[0].name } });
    return sendSuccess(res, { id: req.params.id, name: ex[0].name, status: is_active ? 'active' : 'suspended', is_active });
  } catch (err) { next(err); }
});

router.get('/libraries', async (req, res, next) => {
  try {
    const t = today();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const { rows } = await query(
      `SELECT l.id, l.library_code, l.name, l.city, l.address, l.status::text AS status, l.created_at, o.id AS organization_id, o.name AS organization_name,
              (SELECT COUNT(*) FROM seats s JOIN library_branches b ON b.id = s.branch_id WHERE b.library_id = l.id AND s.is_active)::int AS total_seats,
              (SELECT COUNT(DISTINCT ms.member_id) FROM memberships ms JOIN members m ON m.id = ms.member_id
                 WHERE m.library_id = l.id AND ms.status = 'active' AND $1::date BETWEEN ms.start_date AND ms.end_date)::int AS active_students
       FROM libraries l JOIN organizations o ON o.id = l.organization_id
       WHERE ($2 = '' OR l.name ILIKE '%'||$2||'%' OR l.city ILIKE '%'||$2||'%' OR o.name ILIKE '%'||$2||'%')
       ORDER BY l.created_at DESC`, [t, search]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.patch('/libraries/:id', async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(['active', 'inactive', 'suspended']) }).parse(req.body);
    const { rows: ex } = await query('SELECT id, name, organization_id, status::text AS status FROM libraries WHERE id = $1', [req.params.id]);
    if (!ex[0]) throw new NotFoundError('Library');
    await query('UPDATE libraries SET status = $2, updated_at = NOW() WHERE id = $1', [req.params.id, status]);
    await logActivity(req, { action: 'founder.library_status', resourceType: 'library', resourceId: req.params.id, libraryId: req.params.id,
      organizationId: ex[0].organization_id, oldValues: { status: ex[0].status }, newValues: { status, name: ex[0].name } });
    return sendSuccess(res, { ...ex[0], status });
  } catch (err) { next(err); }
});

router.get('/activity', async (req, res, next) => {
  try {
    const q = req.query; const { p, l, offset } = paging(q, 50);
    const search = typeof q.search === 'string' ? q.search.trim() : '';
    const roles = typeof q.role === 'string' && q.role ? (ROLE_GROUPS[q.role] ?? [q.role]) : null;
    const where = `($1 = '' OR a.action ILIKE '%'||$1||'%' OR p.full_name ILIKE '%'||$1||'%' OR o.name ILIKE '%'||$1||'%') AND ($2::text[] IS NULL OR a.role = ANY($2))`;
    const [{ rows }, { rows: cnt }] = await Promise.all([
      query(`SELECT a.id, a.action, a.resource_type, a.resource_id, a.role, a.old_values, a.new_values, a.created_at,
                    p.full_name AS user_name, o.name AS organization_name, l.name AS library_name
             FROM audit_logs a LEFT JOIN profiles p ON p.id = a.user_id LEFT JOIN organizations o ON o.id = a.organization_id
             LEFT JOIN libraries l ON l.id = a.library_id WHERE ${where} ORDER BY a.created_at DESC LIMIT $3 OFFSET $4`, [search, roles, l, offset]),
      query(`SELECT COUNT(*)::int AS n FROM audit_logs a LEFT JOIN profiles p ON p.id = a.user_id LEFT JOIN organizations o ON o.id = a.organization_id WHERE ${where}`, [search, roles]),
    ]);
    return sendPaginated(res, rows, cnt[0].n, p, l);
  } catch (err) { next(err); }
});

router.get('/support', async (req, res, next) => {
  try {
    const status = req.query.status === 'open' || req.query.status === 'closed' ? req.query.status : null;
    const { rows } = await query(
      `SELECT sr.*, p.full_name, p.phone, o.name AS organization_name, rp.full_name AS responded_by_name
       FROM support_requests sr JOIN profiles p ON p.id = sr.profile_id LEFT JOIN organizations o ON o.id = sr.organization_id
       LEFT JOIN profiles rp ON rp.id = sr.responded_by
       WHERE ($1::text IS NULL OR sr.status = $1) ORDER BY (sr.status = 'open') DESC, sr.created_at DESC LIMIT 300`, [status]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.patch('/support/:id', async (req, res, next) => {
  try {
    const b = z.object({ status: z.enum(['open', 'closed']).optional(), response: z.string().trim().min(1).max(4000).optional() }).parse(req.body);
    const { rows } = await query(
      `UPDATE support_requests SET status = COALESCE($2, status), response = COALESCE($3, response),
         responded_by = CASE WHEN $3::text IS NOT NULL THEN $4 ELSE responded_by END, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id, b.status ?? null, b.response ?? null, req.user!.id]);
    if (!rows[0]) throw new NotFoundError('Support request');
    if (b.response) {
      await query(`INSERT INTO notifications (organization_id, recipient_id, type, title, body, data, sent_via)
                   VALUES ($1,$2,'system',$3,$4,$5,ARRAY['in_app'])`,
        [rows[0].organization_id, rows[0].profile_id, `Support reply: ${rows[0].subject}`, b.response, JSON.stringify({ kind: 'support', support_id: rows[0].id })]);
    }
    await logActivity(req, { action: 'founder.support_updated', resourceType: 'support_request', resourceId: rows[0].id, organizationId: rows[0].organization_id, newValues: b });
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

router.post('/announcements', async (req, res, next) => {
  try {
    const b = z.object({
      title: z.string().trim().min(2).max(160), message: z.string().trim().min(2).max(4000),
      audience: z.enum(['owners', 'librarians', 'students', 'everyone']).default('everyone'),
      starts_at: z.string().optional().nullable(), expires_at: z.string().optional().nullable(),
    }).parse(req.body);
    const { rows } = await query(
      `INSERT INTO announcements (organization_id, title, message, audience, starts_at, expires_at, created_by, created_by_role)
       VALUES (NULL,$1,$2,$3,COALESCE($4::timestamptz, NOW()),$5,$6,'founder') RETURNING *`,
      [b.title, b.message, b.audience, b.starts_at ?? null, b.expires_at ?? null, req.user!.id]);
    await deliverDueAnnouncements();
    const { rows: out } = await query(`SELECT a.*, (SELECT COUNT(*) FROM notifications n WHERE n.announcement_id = a.id)::int AS recipients FROM announcements a WHERE a.id = $1`, [rows[0].id]);
    await logActivity(req, { action: 'founder.announcement', resourceType: 'announcement', resourceId: rows[0].id, newValues: { title: b.title, audience: b.audience } });
    return sendSuccess(res, out[0], `Sent to ${out[0].recipients} people`, 201);
  } catch (err) { next(err); }
});

router.get('/announcements', async (_req, res, next) => {
  try {
    await deliverDueAnnouncements();
    const { rows } = await query(`SELECT a.*, (SELECT COUNT(*) FROM notifications n WHERE n.announcement_id = a.id)::int AS recipients
      FROM announcements a WHERE a.created_by_role = 'founder' ORDER BY a.created_at DESC LIMIT 100`);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

export default router;
