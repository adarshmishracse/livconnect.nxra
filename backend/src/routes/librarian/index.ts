import { Router, Request, Response, NextFunction } from 'express';
import { query } from '../../db/pool';
import { authenticate, requireOrg, requireRole } from '../../middleware/auth.middleware';
import { sendSuccess } from '../../utils/response';
import { AppError, NotFoundError } from '../../utils/errors';
import { LIBRARIAN_ROLES } from '../../utils/access';
import { istNow, toMinutes } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { libraryFor, myLibraryIds } from './core';
import {
  EXPIRING_DAYS, FEE_PAID_SQL, money, num, optText, requireText, orgSettings, deliverDueAnnouncements, announcementStats,
} from './shared';
import studentsRouter from './students';
import bookingsRouter from './bookings';
import moneyRouter from './money';
import dailyRouter from './daily';

const router = Router();
router.use(authenticate, requireOrg, requireRole(...LIBRARIAN_ROLES));

const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

/** Libraries assigned to this librarian (for a library switcher). */
router.get('/libraries', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT id, name, address, city, library_code, logo_url FROM libraries WHERE id = ANY($1::uuid[]) ORDER BY created_at`, [ids]);
  sendSuccess(res, rows);
}));

/** Active membership plans of the current library (for renew / add-student plan pickers). */
router.get('/plans', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const { rows } = await query(
    `SELECT id, name, duration_days, base_fee::float AS base_fee FROM membership_plans
     WHERE library_id=$1 AND is_active ORDER BY duration_days, name`, [lib.id]);
  sendSuccess(res, rows);
}));

// ── L1 Dashboard ─────────────────────────────────────────────────────────
router.get('/dashboard', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const today = istNow().date;
  const [cards, shifts, att, activity] = await Promise.all([
    query(
      `SELECT
         (SELECT COUNT(*) FROM members m WHERE m.library_id=$1 AND m.deleted_at IS NULL)::int AS total_students,
         (SELECT COUNT(DISTINCT ms.member_id) FROM memberships ms JOIN members m ON m.id=ms.member_id
           WHERE m.library_id=$1 AND m.deleted_at IS NULL AND ms.status='active' AND $3::date BETWEEN ms.start_date AND ms.end_date)::int AS active_students,
         (SELECT COUNT(*) FROM seats s WHERE s.branch_id=$2 AND s.is_active)::int AS total_seats,
         (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa WHERE sa.branch_id=$2 AND sa.is_active AND $3::date BETWEEN sa.start_date AND sa.end_date)::int AS occupied_seats,
         (SELECT COUNT(*) FROM seats s WHERE s.branch_id=$2 AND s.is_active AND s.status::text IN ('blocked','maintenance'))::int AS unavailable_seats,
         (SELECT COUNT(*) FROM attendance_records ar WHERE ar.branch_id=$2 AND ar.attendance_date=$3 AND ar.verification IS DISTINCT FROM 'gps_failed')::int AS today_attendance,
         (SELECT COUNT(*) FROM booking_requests b WHERE b.library_id=$1 AND b.status='pending')::int AS pending_bookings,
         (SELECT COUNT(*) FROM memberships ms JOIN members m ON m.id=ms.member_id
           WHERE m.library_id=$1 AND ms.status='active' AND ms.end_date BETWEEN $3::date AND $3::date + ${EXPIRING_DAYS})::int AS expiring_memberships,
         (SELECT COALESCE(SUM(CASE WHEN pt.transaction_type='refund' THEN -pt.amount ELSE pt.amount - COALESCE(pt.discount_amount,0) END),0)
           FROM payment_transactions pt WHERE pt.branch_id=$2 AND pt.status='completed' AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date=$3)::float AS today_collection,
         (SELECT COALESCE(SUM(GREATEST(fr.amount_due - ${FEE_PAID_SQL}, 0)),0) FROM fee_records fr WHERE fr.library_id=$1)::float AS pending_fees,
         (SELECT COUNT(*) FROM complaints c WHERE c.library_id=$1 AND c.status IN ('open','in_progress','escalated'))::int AS pending_complaints`,
      [lib.id, lib.branch_id, today]),
    query(
      `SELECT st.id, st.name, to_char(st.start_time,'HH24:MI') AS start_time, to_char(st.end_time,'HH24:MI') AS end_time, st.capacity,
              (SELECT COUNT(*) FROM seats s WHERE s.branch_id=st.branch_id AND s.is_active AND s.status::text NOT IN ('blocked','maintenance'))::int AS seats,
              (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa WHERE sa.shift_template_id=st.id AND sa.is_active
                 AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS allocated
       FROM shift_templates st WHERE st.branch_id=$1 AND st.is_active ORDER BY st.start_time`, [lib.branch_id, today]),
    query(
      `SELECT ar.id, m.full_name AS student_name, m.membership_number AS student_id, p.student_code, st.name AS shift_name,
              ar.check_in_time, ar.status::text AS status, ar.verification
       FROM attendance_records ar JOIN members m ON m.id=ar.member_id LEFT JOIN profiles p ON p.id=m.profile_id
       LEFT JOIN shift_templates st ON st.id=ar.shift_template_id
       WHERE ar.branch_id=$1 AND ar.attendance_date=$2 AND ar.verification IS DISTINCT FROM 'gps_failed'
       ORDER BY ar.check_in_time DESC LIMIT 20`, [lib.branch_id, today]),
    recentActivity(lib.id, lib.branch_id, 10),
  ]);
  const c = cards.rows[0];
  sendSuccess(res, {
    library: { id: lib.id, name: lib.name },
    cards: {
      total_students: c.total_students, active_students: c.active_students, total_seats: c.total_seats,
      occupied_seats: c.occupied_seats, available_seats: Math.max(0, c.total_seats - c.occupied_seats - c.unavailable_seats),
      today_attendance: c.today_attendance, pending_bookings: c.pending_bookings, expiring_memberships: c.expiring_memberships,
      today_collection: money(c.today_collection), pending_fees: money(c.pending_fees), pending_complaints: c.pending_complaints,
    },
    shift_occupancy: shifts.rows.map(s => {
      const total = s.capacity > 0 ? Math.min(s.capacity, s.seats) : s.seats;
      return {
        shift_id: s.id, shift_name: s.name, start_time: s.start_time, end_time: s.end_time,
        total_seats: total, allocated_seats: s.allocated, available_seats: Math.max(0, total - s.allocated),
        occupancy_pct: total > 0 ? Math.round((s.allocated / total) * 100) : 0,
      };
    }),
    today_attendance: att.rows,
    recent_activity: activity,
  });
}));

export async function recentActivity(libraryId: string, branchId: string, limit: number) {
  const { rows } = await query(
    `SELECT * FROM (
       SELECT 'registration' AS type, 'New student registered' AS title, m.full_name AS subtitle, m.created_at AS at
         FROM members m WHERE m.library_id=$1
       UNION ALL SELECT 'booking_request', 'Booking request ' || b.request_no, p.full_name, b.created_at
         FROM booking_requests b JOIN profiles p ON p.id=b.profile_id WHERE b.library_id=$1 AND b.kind='new'
       UNION ALL SELECT 'renewal_request', 'Renewal request ' || b.request_no, p.full_name, b.created_at
         FROM booking_requests b JOIN profiles p ON p.id=b.profile_id WHERE b.library_id=$1 AND b.kind='renewal'
       UNION ALL SELECT CASE WHEN b.kind='renewal' THEN 'renewal_approved' ELSE 'booking_approved' END,
              CASE WHEN b.kind='renewal' THEN 'Membership renewed' ELSE 'Booking approved' END, p.full_name, b.decided_at
         FROM booking_requests b JOIN profiles p ON p.id=b.profile_id WHERE b.library_id=$1 AND b.status='approved'
       UNION ALL SELECT 'payment', 'Payment ₹' || to_char(pt.amount, 'FM999999990.00') || ' recorded', m.full_name, pt.payment_date
         FROM payment_transactions pt JOIN members m ON m.id=pt.member_id WHERE pt.branch_id=$2 AND pt.status='completed' AND pt.transaction_type <> 'refund'
       UNION ALL SELECT 'complaint', 'Complaint ' || c.ticket_no, COALESCE(c.title, c.category), c.created_at
         FROM complaints c WHERE c.library_id=$1
     ) a WHERE at IS NOT NULL ORDER BY at DESC LIMIT $3`,
    [libraryId, branchId, limit]);
  return rows;
}

// ── L2 Shifts ────────────────────────────────────────────────────────────
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function shiftBody(b: any, partial: boolean) {
  const out: Record<string, any> = {};
  if (!partial || b.name !== undefined) out.name = requireText(b.name, 'Shift name', 1, 80);
  for (const k of ['start_time', 'end_time'] as const) {
    if (!partial || b[k] !== undefined) {
      if (toMinutes(b[k]) === null) throw new AppError(`${k.replace('_', ' ')} must be HH:MM`, 400, 'VALIDATION_ERROR');
      out[k] = String(b[k]).slice(0, 5);
    }
  }
  if (b.working_days !== undefined || b.applicable_days !== undefined) {
    const days = b.working_days ?? b.applicable_days;
    if (!Array.isArray(days) || !days.length || days.some((d: any) => !DAYS.includes(String(d).toLowerCase()))) {
      throw new AppError('working_days must be a list of weekdays', 400, 'VALIDATION_ERROR');
    }
    out.applicable_days = days.map((d: string) => d.toLowerCase());
  }
  if (b.capacity !== undefined || b.max_capacity !== undefined) {
    const c = Number(b.capacity ?? b.max_capacity);
    if (!Number.isInteger(c) || c < 0) throw new AppError('Capacity must be 0 or more', 400, 'VALIDATION_ERROR');
    out.capacity = c;
  }
  if (b.booking_open !== undefined) out.booking_open = !!b.booking_open;
  if (b.is_active !== undefined || b.status !== undefined) out.is_active = b.is_active !== undefined ? !!b.is_active : b.status === 'active';
  if (b.description !== undefined) out.description = optText(b.description, 500);
  if (b.price !== undefined || b.base_fee !== undefined) {
    const f = Number(b.price ?? b.base_fee);
    if (!Number.isFinite(f) || f < 0) throw new AppError('Price must be 0 or more', 400, 'VALIDATION_ERROR');
    out.base_fee = f;
  }
  return out;
}

const SHIFT_SELECT = `
  SELECT st.id, st.name, st.description, to_char(st.start_time,'HH24:MI') AS start_time, to_char(st.end_time,'HH24:MI') AS end_time,
         st.is_overnight, st.applicable_days AS working_days, st.capacity, st.booking_open, st.is_active,
         CASE WHEN st.is_active THEN 'active' ELSE 'inactive' END AS status, COALESCE(st.base_fee,0)::float AS base_fee,
         (SELECT COUNT(*) FROM seats s WHERE s.branch_id=st.branch_id AND s.is_active AND s.status::text NOT IN ('blocked','maintenance'))::int AS total_seats,
         (SELECT COUNT(DISTINCT sa.member_id) FROM seat_allocations sa WHERE sa.shift_template_id=st.id AND sa.is_active
            AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS assigned_students
  FROM shift_templates st`;

router.get('/shifts', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const { rows } = await query(`${SHIFT_SELECT} WHERE st.branch_id=$1 ORDER BY st.start_time, st.name`, [lib.branch_id, istNow().date]);
  sendSuccess(res, rows.map(s => ({ ...s, total_seat_capacity: s.capacity > 0 ? Math.min(s.capacity, s.total_seats) : s.total_seats })));
}));

router.post('/shifts', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const b = shiftBody(req.body, false);
  const overnight = toMinutes(b.end_time)! <= toMinutes(b.start_time)!;
  const { rows } = await query(
    `INSERT INTO shift_templates (branch_id, organization_id, name, description, start_time, end_time, is_overnight, capacity,
       applicable_days, booking_open, is_active, base_fee)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::shift_day[], ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday']::shift_day[]),
       COALESCE($10,true),COALESCE($11,true),COALESCE($12,0)) RETURNING id`,
    [lib.branch_id, lib.organization_id, b.name, b.description ?? null, b.start_time, b.end_time, overnight, b.capacity ?? 0,
      b.applicable_days ?? null, b.booking_open ?? null, b.is_active ?? null, b.base_fee ?? null]);
  await logActivity(req, { action: 'shift.create', resourceType: 'shift', resourceId: rows[0].id, libraryId: lib.id, newValues: b });
  const { rows: out } = await query(`${SHIFT_SELECT} WHERE st.id=$1`, [rows[0].id, istNow().date]);
  sendSuccess(res, out[0], 'Shift created', 201);
}));

async function myShift(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT st.*, b.library_id FROM shift_templates st JOIN library_branches b ON b.id=st.branch_id
     WHERE st.id=$1 AND b.library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Shift');
  return rows[0];
}

router.patch('/shifts/:id', wrap(async (req, res) => {
  const shift = await myShift(req, req.params.id!);
  const b = shiftBody(req.body, true);
  if (!Object.keys(b).length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  const start = b.start_time ?? String(shift.start_time).slice(0, 5);
  const end = b.end_time ?? String(shift.end_time).slice(0, 5);
  b.is_overnight = toMinutes(end)! <= toMinutes(start)!;
  const cols = Object.keys(b);
  const set = cols.map((k, i) => `${k}=$${i + 2}${k === 'applicable_days' ? '::shift_day[]' : ''}`).join(', ');
  await query(`UPDATE shift_templates SET ${set}, updated_at=NOW() WHERE id=$1`, [shift.id, ...cols.map(k => b[k])]);
  await logActivity(req, {
    action: 'shift.update', resourceType: 'shift', resourceId: shift.id, libraryId: shift.library_id,
    oldValues: Object.fromEntries(cols.map(k => [k, shift[k]])), newValues: b,
  });
  const { rows } = await query(`${SHIFT_SELECT} WHERE st.id=$1`, [shift.id, istNow().date]);
  sendSuccess(res, rows[0]);
}));

router.get('/shifts/:id', wrap(async (req, res) => {
  const shift = await myShift(req, req.params.id!);
  const today = istNow().date;
  const [base, students, pending, collection] = await Promise.all([
    query(`${SHIFT_SELECT} WHERE st.id=$1`, [shift.id, today]),
    query(
      `SELECT m.id AS member_id, m.full_name, m.membership_number AS student_id, p.student_code, p.avatar_url, s.seat_number,
              ms.start_date, ms.end_date
       FROM seat_allocations sa JOIN members m ON m.id=sa.member_id JOIN seats s ON s.id=sa.seat_id
       JOIN memberships ms ON ms.id=sa.membership_id LEFT JOIN profiles p ON p.id=m.profile_id
       WHERE sa.shift_template_id=$1 AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date ORDER BY s.seat_number`,
      [shift.id, today]),
    query(
      `SELECT b.id, b.request_no, p.full_name AS student_name, s.seat_number, b.price::float AS price, b.created_at
       FROM booking_requests b JOIN profiles p ON p.id=b.profile_id LEFT JOIN seats s ON s.id=b.seat_id
       WHERE b.shift_id=$1 AND b.status='pending' ORDER BY b.created_at`, [shift.id]),
    query(
      `SELECT COALESCE(SUM(CASE WHEN pt.transaction_type='refund' THEN -pt.amount ELSE pt.amount - COALESCE(pt.discount_amount,0) END),0)::float AS month
       FROM payment_transactions pt JOIN memberships ms ON ms.id=pt.membership_id
       WHERE ms.shift_template_id=$1 AND pt.status='completed' AND pt.payment_date >= date_trunc('month', NOW())`, [shift.id]),
  ]);
  const s = base.rows[0];
  const total = s.capacity > 0 ? Math.min(s.capacity, s.total_seats) : s.total_seats;
  sendSuccess(res, {
    ...s,
    students: students.rows,
    availability: { total_seats: total, allocated: s.assigned_students, available: Math.max(0, total - s.assigned_students) },
    occupancy_pct: total > 0 ? Math.round((s.assigned_students / total) * 100) : 0,
    pending_bookings: pending.rows,
    collection_this_month: money(collection.rows[0].month),
  });
}));

// ── L14 Announcements ────────────────────────────────────────────────────
router.get('/announcements', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  await deliverDueAnnouncements(lib.organization_id);
  const { rows } = await query(
    `SELECT a.id, a.title, a.message, a.audience, a.shift_id, st.name AS shift_name, a.student_profile_ids, a.starts_at, a.expires_at,
            a.created_at, a.delivered_at, p.full_name AS created_by_name, a.created_by_role
     FROM announcements a LEFT JOIN shift_templates st ON st.id=a.shift_id LEFT JOIN profiles p ON p.id=a.created_by
     WHERE a.organization_id=$1 AND (a.library_ids IS NULL OR $2 = ANY(a.library_ids)) AND a.audience IN ('students','librarians','both')
     ORDER BY a.created_at DESC LIMIT 100`, [lib.organization_id, lib.id]);
  const stats = await announcementStats(rows.map(r => r.id));
  sendSuccess(res, rows.map(r => {
    const st = stats.get(r.id) ?? { delivered: 0, read: 0 };
    const now = Date.now();
    const status = r.expires_at && Date.parse(r.expires_at) <= now ? 'expired'
      : Date.parse(r.starts_at) > now ? 'scheduled' : 'delivered';
    return {
      ...r,
      target_audience: r.student_profile_ids?.length ? `${r.student_profile_ids.length} selected students`
        : r.shift_name ? `${r.shift_name} shift students` : r.audience === 'students' ? 'All students' : r.audience,
      delivery_status: status, delivered_count: st.delivered, read_count: st.read,
    };
  }));
}));

router.post('/announcements', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const title = requireText(req.body.title, 'Title', 2, 160);
  const message = requireText(req.body.message, 'Message', 2, 4000);
  let shiftId: string | null = req.body.shift_id || req.body.target_shift_id || null;
  if (shiftId) {
    const { rows } = await query('SELECT 1 FROM shift_templates WHERE id=$1 AND branch_id=$2', [shiftId, lib.branch_id]);
    if (!rows[0]) throw new NotFoundError('Shift');
  }
  let students: string[] | null = Array.isArray(req.body.student_profile_ids) && req.body.student_profile_ids.length ? req.body.student_profile_ids : null;
  if (!students && Array.isArray(req.body.member_ids) && req.body.member_ids.length) {
    const { rows } = await query('SELECT profile_id FROM members WHERE id = ANY($1::uuid[]) AND library_id=$2 AND profile_id IS NOT NULL', [req.body.member_ids, lib.id]);
    students = rows.map(r => r.profile_id);
  }
  if (students) {
    const { rows } = await query('SELECT COUNT(DISTINCT profile_id)::int AS n FROM members WHERE profile_id = ANY($1::uuid[]) AND library_id=$2 AND deleted_at IS NULL', [students, lib.id]);
    if (rows[0].n !== new Set(students).size) throw new AppError('Some selected students are not in this library', 400, 'VALIDATION_ERROR');
  }
  const startsAt = req.body.starts_at || req.body.start_date || null;
  const expiresAt = req.body.expires_at || req.body.expiry_date || null;
  if (startsAt && Number.isNaN(Date.parse(startsAt))) throw new AppError('Start date is invalid', 400, 'VALIDATION_ERROR');
  if (expiresAt && (Number.isNaN(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.parse(startsAt ?? new Date().toISOString()))) {
    throw new AppError('Expiry must be after the start', 400, 'VALIDATION_ERROR');
  }
  const { rows } = await query(
    `INSERT INTO announcements (organization_id, title, message, library_ids, audience, shift_id, student_profile_ids, starts_at, expires_at, created_by, created_by_role)
     VALUES ($1,$2,$3,ARRAY[$4::uuid],'students',$5,$6,COALESCE($7::timestamptz, NOW()),$8,$9,$10) RETURNING *`,
    [lib.organization_id, title, message, lib.id, shiftId, students, startsAt, expiresAt, req.user!.id, req.user!.role]);
  await deliverDueAnnouncements(lib.organization_id);
  await logActivity(req, { action: 'announcement.create', resourceType: 'announcement', resourceId: rows[0].id, libraryId: lib.id, newValues: { title, shift_id: shiftId } });
  sendSuccess(res, rows[0], 'Announcement created', 201);
}));

// ── L16 Library information ──────────────────────────────────────────────
router.get('/library-info', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const [{ rows: l }, { rows: shifts }, settings, { rows: owner }] = await Promise.all([
    query(
      `SELECT id, name, library_code, description, logo_url, photos, address, city, state, postal_code, contact_phone, contact_email,
              latitude, longitude, attendance_radius_m, to_char(opens_at,'HH24:MI') AS opens_at, to_char(closes_at,'HH24:MI') AS closes_at,
              working_days, facilities, policies AS rules, status
       FROM libraries WHERE id=$1`, [lib.id]),
    query(`${SHIFT_SELECT} WHERE st.branch_id=$1 AND st.is_active ORDER BY st.start_time`, [lib.branch_id, istNow().date]),
    orgSettings(lib.organization_id),
    query(`SELECT full_name, phone, email FROM profiles WHERE organization_id=$1 AND role='library_owner' AND is_active ORDER BY created_at LIMIT 1`, [lib.organization_id]),
  ]);
  sendSuccess(res, {
    library: l[0],
    shifts,
    attendance_policy: {
      gps_verification: settings.attendance.gps_verification,
      radius_m: num(l[0].attendance_radius_m) || settings.attendance.default_radius_m,
      checkin_window_minutes: settings.attendance.checkin_window_minutes,
      manual_attendance_allowed: settings.attendance.allow_manual,
    },
    seat_allocation_rules: settings.rules,
    owner_contact: owner[0] ?? null,
  });
}));

router.use(studentsRouter);
router.use(bookingsRouter);
router.use(moneyRouter);
router.use(dailyRouter);

export default router;
