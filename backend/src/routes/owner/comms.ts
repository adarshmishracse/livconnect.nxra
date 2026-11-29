import { Router, Request } from 'express';
import { z } from 'zod';
import { query } from '../../db/pool';
import { sendSuccess, sendPaginated } from '../../utils/response';
import { AppError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/audit';
import { deliverDueAnnouncements } from '../../utils/announcements';
import { paging } from '../../utils/sql';
import { orgOf, optUuid } from './common';

const router = Router();

// ── Announcements (O11) ───────────────────────────────────────────────────
export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(4000),
  library_ids: z.array(z.string().uuid()).optional().nullable(),
  audience: z.enum(['students', 'librarians', 'both']).default('students'),
  shift_id: z.string().uuid().optional().nullable(),
  student_profile_ids: z.array(z.string().uuid()).optional().nullable(),
  starts_at: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable(),
  expires_at: z.string().datetime({ offset: true }).optional().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable(),
});

export const ANNOUNCEMENT_SELECT = `
  SELECT a.id, a.title, a.message, a.library_ids, a.audience, a.shift_id, a.student_profile_ids, a.starts_at, a.expires_at,
         a.delivered_at, a.created_at, a.created_by_role, p.full_name AS created_by_name,
         CASE WHEN a.expires_at IS NOT NULL AND a.expires_at <= NOW() THEN 'expired'
              WHEN a.delivered_at IS NOT NULL THEN 'delivered'
              WHEN a.starts_at > NOW() THEN 'scheduled' ELSE 'pending' END AS delivery_status,
         (SELECT COUNT(*) FROM notifications n WHERE n.announcement_id = a.id)::int AS recipients,
         (SELECT COUNT(*) FROM notifications n WHERE n.announcement_id = a.id AND n.is_read)::int AS read_count,
         COALESCE((SELECT array_agg(l.name ORDER BY l.name) FROM libraries l WHERE l.id = ANY(a.library_ids)), ARRAY[]::text[]) AS library_names
  FROM announcements a LEFT JOIN profiles p ON p.id = a.created_by`;

router.get('/announcements', async (req, res, next) => {
  try {
    await deliverDueAnnouncements();
    const { rows } = await query(`${ANNOUNCEMENT_SELECT} WHERE a.organization_id = $1 ORDER BY a.created_at DESC LIMIT 200`, [orgOf(req)]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.post('/announcements', async (req, res, next) => {
  try {
    const b = announcementSchema.parse(req.body);
    if (b.library_ids?.length) {
      const { rows } = await query('SELECT COUNT(*)::int AS n FROM libraries WHERE id = ANY($1::uuid[]) AND organization_id = $2', [b.library_ids, orgOf(req)]);
      if (rows[0].n !== new Set(b.library_ids).size) throw new NotFoundError('Library');
    }
    if (b.shift_id) {
      const { rows } = await query('SELECT 1 FROM shift_templates WHERE id = $1 AND organization_id = $2', [b.shift_id, orgOf(req)]);
      if (!rows[0]) throw new NotFoundError('Shift');
    }
    if (b.student_profile_ids?.length) {
      const { rows } = await query(`SELECT COUNT(DISTINCT profile_id)::int AS n FROM members WHERE profile_id = ANY($1::uuid[]) AND organization_id = $2`, [b.student_profile_ids, orgOf(req)]);
      if (rows[0].n !== new Set(b.student_profile_ids).size) throw new NotFoundError('Student');
    }
    if (b.starts_at && b.expires_at && new Date(b.expires_at) <= new Date(b.starts_at)) throw new AppError('Expiry must be after the start date', 400, 'VALIDATION_ERROR');
    const { rows } = await query(
      `INSERT INTO announcements (organization_id, title, message, library_ids, audience, shift_id, student_profile_ids, starts_at, expires_at, created_by, created_by_role)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::timestamptz, NOW()),$9,$10,'owner') RETURNING id`,
      [orgOf(req), b.title, b.message, b.library_ids?.length ? b.library_ids : null, b.audience, b.shift_id ?? null,
        b.student_profile_ids?.length ? b.student_profile_ids : null, b.starts_at ?? null, b.expires_at ?? null, req.user!.id]);
    await deliverDueAnnouncements();
    const { rows: out } = await query(`${ANNOUNCEMENT_SELECT} WHERE a.id = $1`, [rows[0].id]);
    await logActivity(req, { action: 'announcement.created', resourceType: 'announcement', resourceId: rows[0].id, libraryId: b.library_ids?.length === 1 ? b.library_ids[0] : null,
      newValues: { title: b.title, audience: b.audience, starts_at: b.starts_at ?? 'now' } });
    return sendSuccess(res, out[0], out[0].delivery_status === 'scheduled' ? 'Announcement scheduled' : `Sent to ${out[0].recipients} people`, 201);
  } catch (err) { next(err); }
});

// ── Activity logs (O12) ───────────────────────────────────────────────────
router.get('/activity', async (req, res, next) => {
  try {
    const q = req.query; const { p, l, offset } = paging(q, 50);
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const params = [orgOf(req), typeof q.search === 'string' ? q.search.trim() : '', optUuid(q.user_id),
      typeof q.role === 'string' && q.role ? q.role : null, optUuid(q.library_id),
      typeof q.from === 'string' && iso.test(q.from) ? q.from : null, typeof q.to === 'string' && iso.test(q.to) ? q.to : null];
    const roleGroup = `CASE WHEN a.role IN ('library_owner','library_admin') THEN 'owner' WHEN a.role IN ('librarian','branch_manager','staff') THEN 'librarian'
                            WHEN a.role = 'member' THEN 'student' WHEN a.role = 'super_admin' THEN 'founder' ELSE a.role END`;
    const where = `a.organization_id = $1
      AND ($2 = '' OR a.action ILIKE '%'||$2||'%' OR a.resource_type ILIKE '%'||$2||'%' OR p.full_name ILIKE '%'||$2||'%' OR a.new_values::text ILIKE '%'||$2||'%')
      AND ($3::uuid IS NULL OR a.user_id = $3) AND ($4::text IS NULL OR ${roleGroup} = $4 OR a.role = $4)
      AND ($5::uuid IS NULL OR a.library_id = $5)
      AND ($6::date IS NULL OR (a.created_at AT TIME ZONE 'Asia/Kolkata')::date >= $6) AND ($7::date IS NULL OR (a.created_at AT TIME ZONE 'Asia/Kolkata')::date <= $7)`;
    const [{ rows }, { rows: cnt }] = await Promise.all([
      query(`SELECT a.id, 'LOG-' || upper(substr(replace(a.id::text,'-',''),1,8)) AS log_id, a.user_id, p.full_name AS user_name, ${roleGroup} AS role,
                    a.action, a.resource_type, a.resource_id, a.library_id, l.name AS library_name, a.old_values, a.new_values, a.created_at
             FROM audit_logs a LEFT JOIN profiles p ON p.id = a.user_id LEFT JOIN libraries l ON l.id = a.library_id
             WHERE ${where} ORDER BY a.created_at DESC LIMIT $8 OFFSET $9`, [...params, l, offset]),
      query(`SELECT COUNT(*)::int AS n FROM audit_logs a LEFT JOIN profiles p ON p.id = a.user_id WHERE ${where}`, params),
    ]);
    return sendPaginated(res, rows, cnt[0].n, p, l);
  } catch (err) { next(err); }
});

// ── Settings (O13) ────────────────────────────────────────────────────────
const settingsSchema = z.object({
  business_name: z.string().trim().min(2).max(160).optional(),
  app_name: z.string().trim().min(2).max(60).optional(),
  logo_url: z.string().trim().max(500).nullable().optional(),
  business_phone: z.string().trim().max(20).nullable().optional(),
  business_email: z.string().trim().email().nullable().optional().or(z.literal('').transform(() => null)),
  business_address: z.string().trim().max(300).nullable().optional(),
  currency: z.string().trim().length(3).optional(),
  timezone: z.string().trim().max(60).optional(),
  rules: z.object({
    membership: z.string().max(2000), renewal: z.string().max(2000), cancellation: z.string().max(2000), payment_adjustment: z.string().max(2000),
  }).partial().optional(),
  attendance: z.object({
    gps_verification: z.boolean(), default_radius_m: z.coerce.number().int().min(20).max(5000),
    checkin_window_minutes: z.coerce.number().int().min(0).max(240), allow_manual: z.boolean(),
  }).partial().optional(),
  security: z.object({ min_password_length: z.coerce.number().int().min(6).max(64), session_days: z.coerce.number().int().min(1).max(90) }).partial().optional(),
});

async function loadSettings(req: Request) {
  const { rows } = await query('SELECT id, name, logo_url, settings FROM organizations WHERE id = $1', [orgOf(req)]);
  if (!rows[0]) throw new NotFoundError('Organization');
  const s = rows[0].settings ?? {};
  return { organization_id: rows[0].id, business_name: rows[0].name, ...s, logo_url: s.logo_url ?? rows[0].logo_url ?? null };
}

router.get('/settings', async (req, res, next) => {
  try { return sendSuccess(res, await loadSettings(req)); } catch (err) { next(err); }
});

router.patch('/settings', async (req, res, next) => {
  try {
    const b = settingsSchema.parse(req.body);
    const before = await loadSettings(req);
    const merged: any = { ...before };
    delete merged.organization_id;
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue;
      merged[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...(before as any)[k], ...v } : v;
    }
    const { business_name, ...settings } = merged;
    await query(`UPDATE organizations SET name = $2, logo_url = $3, settings = $4, updated_at = NOW() WHERE id = $1`,
      [orgOf(req), business_name, settings.logo_url ?? null, JSON.stringify(settings)]);
    if (b.attendance?.default_radius_m !== undefined) {
      // New default radius applies to libraries still on the old default.
      await query('UPDATE libraries SET attendance_radius_m = $2 WHERE organization_id = $1 AND attendance_radius_m = $3',
        [orgOf(req), b.attendance.default_radius_m, (before as any).attendance?.default_radius_m ?? 150]);
    }
    await logActivity(req, { action: 'settings.updated', resourceType: 'organization', resourceId: orgOf(req),
      oldValues: Object.fromEntries(Object.keys(b).map(k => [k, (before as any)[k]])), newValues: b });
    return sendSuccess(res, await loadSettings(req));
  } catch (err) { next(err); }
});

export default router;
