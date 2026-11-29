import { Router, Request } from 'express';
import { z } from 'zod';
import { pool, query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/audit';
import { COLLECTED, FEE_BALANCES, MEMBERSHIP_STATUS, dateRange, orgOf, ownLibrary, todayIST } from './common';

const router = Router();

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const time = z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/, 'Use HH:MM');
const libSchema = z.object({
  name: z.string().trim().min(2).max(120),
  logo_url: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  contact_phone: z.string().trim().max(20).nullable().optional(),
  contact_email: z.string().trim().email().nullable().optional().or(z.literal('').transform(() => null)),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().max(80).nullable().optional(),
  state: z.string().trim().max(80).nullable().optional(),
  postal_code: z.string().trim().max(12).nullable().optional(),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  attendance_radius_m: z.coerce.number().int().min(20).max(5000).optional(),
  opens_at: time.nullable().optional(),
  closes_at: time.nullable().optional(),
  working_days: z.array(z.enum(DAYS)).optional(),
  holidays: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().max(80).optional(), is_recurring: z.boolean().optional() })).optional(),
  facilities: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  policies: z.string().trim().max(4000).nullable().optional(),
  photos: z.array(z.string().trim().max(500)).max(10).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
const COLS = ['name', 'logo_url', 'description', 'contact_phone', 'contact_email', 'address', 'city', 'state', 'postal_code',
  'latitude', 'longitude', 'attendance_radius_m', 'opens_at', 'closes_at', 'working_days', 'facilities', 'policies', 'photos', 'status'] as const;

const STATS = (today: string, from: string, to: string) => `
  (SELECT COUNT(*) FROM floors f WHERE f.library_id = l.id)::int AS total_floors,
  (SELECT COUNT(*) FROM seats s JOIN library_branches b ON b.id = s.branch_id WHERE b.library_id = l.id AND s.is_active)::int AS total_seats,
  (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa JOIN library_branches b ON b.id = sa.branch_id
     WHERE b.library_id = l.id AND sa.is_active AND '${today}'::date BETWEEN sa.start_date AND sa.end_date)::int AS occupied_seats,
  (SELECT COUNT(*) FROM seats s JOIN library_branches b ON b.id = s.branch_id
     WHERE b.library_id = l.id AND s.is_active AND s.status::text IN ('blocked','maintenance'))::int AS unusable_seats,
  (SELECT COUNT(*) FROM members m WHERE m.library_id = l.id AND m.deleted_at IS NULL)::int AS total_students,
  (SELECT COUNT(DISTINCT ms.member_id) FROM memberships ms JOIN members m ON m.id = ms.member_id
     WHERE m.library_id = l.id AND m.deleted_at IS NULL AND ms.status = 'active' AND '${today}'::date BETWEEN ms.start_date AND ms.end_date)::int AS active_students,
  (SELECT COALESCE(SUM(${COLLECTED}),0)::float FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id
     WHERE b.library_id = l.id AND pt.status = 'completed'
       AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN '${from}'::date AND '${to}'::date) AS monthly_collection,
  (SELECT COALESCE(SUM(e.amount),0)::float FROM expenses e WHERE e.library_id = l.id AND e.status <> 'rejected'
     AND e.expense_date BETWEEN '${from}'::date AND '${to}'::date) AS monthly_expenses`;

function shape(l: any) {
  const available = Math.max(0, l.total_seats - l.occupied_seats - (l.unusable_seats ?? 0));
  return { ...l, available_seats: available, status: String(l.status ?? 'active'), occupancy_pct: l.total_seats ? Math.round((l.occupied_seats / l.total_seats) * 100) : 0 };
}

// O2 list — search by name / location, filter by status, sort by seats | students | collection.
router.get('/libraries', async (req, res, next) => {
  try {
    const { from, to } = dateRange(req.query);
    const today = todayIST();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = req.query.status === 'active' || req.query.status === 'inactive' ? req.query.status : null;
    const { rows } = await query(
      `SELECT l.id, l.library_code, l.name, l.logo_url, l.address, l.city, l.state, l.status::text AS status, ${STATS(today, from, to)}
       FROM libraries l WHERE l.organization_id = $1
         AND ($2 = '' OR l.name ILIKE '%' || $2 || '%' OR l.address ILIKE '%' || $2 || '%' OR l.city ILIKE '%' || $2 || '%')
         AND ($3::text IS NULL OR l.status::text = $3)
       ORDER BY l.created_at`,
      [orgOf(req), search, status]
    );
    const sortKey = ({ seats: 'total_seats', students: 'active_students', collection: 'monthly_collection' } as Record<string, string>)[String(req.query.sort)];
    const out = rows.map(shape);
    if (sortKey) out.sort((a: any, b: any) => b[sortKey] - a[sortKey]);
    return sendSuccess(res, out);
  } catch (err) { next(err); }
});

async function nextLibraryCode(db: { query: any }, org: string) {
  const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM libraries WHERE organization_id = $1`, [org]);
  return `LIB-${String(rows[0].n + 1).padStart(3, '0')}`;
}

router.post('/libraries', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const b = libSchema.parse(req.body);
    const org = orgOf(req);
    await client.query('BEGIN');
    const code = await nextLibraryCode(client, org);
    const cols = COLS.filter(k => (b as any)[k] !== undefined);
    const { rows } = await client.query(
      `INSERT INTO libraries (organization_id, code, library_code, timing_updated_at ${cols.map(c => ', ' + c).join('')})
       VALUES ($1, $2, $2, NOW() ${cols.map((_, i) => `, $${i + 3}`).join('')}) RETURNING *`,
      [org, code, ...cols.map(c => (b as any)[c])]
    );
    const lib = rows[0];
    await client.query(
      `INSERT INTO library_branches (library_id, organization_id, name, code, address, city, is_main_branch, status)
       VALUES ($1, $2, $3, 'MAIN', $4, $5, true, 'active')`,
      [lib.id, org, `${lib.name} — Main`, lib.address, lib.city]
    );
    for (const h of b.holidays ?? []) {
      await client.query(
        `INSERT INTO library_holidays (library_id, organization_id, name, holiday_date, is_recurring) VALUES ($1,$2,$3,$4,$5)`,
        [lib.id, org, h.name ?? 'Holiday', h.date, h.is_recurring ?? false]
      );
    }
    await logActivity(client, { action: 'library.created', resourceType: 'library', resourceId: lib.id, libraryId: lib.id, newValues: b }, req);
    await client.query('COMMIT');
    return sendSuccess(res, lib, 'Library created', 201);
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); } finally { client.release(); }
});

// O3 details + performance cards
router.get('/libraries/:id', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { from, to } = dateRange(req.query);
    const { rows } = await query(
      `SELECT l.*, l.status::text AS status, to_char(l.opens_at,'HH24:MI') AS opens_at, to_char(l.closes_at,'HH24:MI') AS closes_at,
              ${STATS(todayIST(), from, to)},
              (SELECT COUNT(*) FROM memberships ms JOIN members m ON m.id = ms.member_id WHERE m.library_id = l.id AND ms.status = 'active' AND ms.end_date >= '${todayIST()}')::int AS active_memberships
       FROM libraries l WHERE l.id = $1`, [req.params.id]);
    const { rows: holidays } = await query(
      `SELECT id, name, holiday_date::text AS date, is_recurring FROM library_holidays WHERE library_id = $1 ORDER BY holiday_date`, [req.params.id]);
    const l = shape(rows[0]);
    return sendSuccess(res, {
      ...l,
      holidays,
      performance: {
        total_floors: l.total_floors, total_seats: l.total_seats, occupied_seats: l.occupied_seats, available_seats: l.available_seats,
        total_students: l.total_students, active_memberships: l.active_memberships, monthly_collection: l.monthly_collection, monthly_expenses: l.monthly_expenses,
      },
    });
  } catch (err) { next(err); }
});

router.patch('/libraries/:id', async (req, res, next) => {
  try {
    const before = await ownLibrary(req, req.params.id!);
    const b = libSchema.partial().parse(req.body);
    const cols = COLS.filter(k => (b as any)[k] !== undefined);
    if (!cols.length && !b.holidays) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    const timingChanged = cols.some(c => ['opens_at', 'closes_at', 'working_days'].includes(c));
    let lib = before;
    if (cols.length) {
      const { rows } = await query(
        `UPDATE libraries SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}${timingChanged ? ', timing_updated_at = NOW()' : ''}, updated_at = NOW()
         WHERE id = $1 RETURNING *`, [req.params.id, ...cols.map(c => (b as any)[c])]);
      lib = rows[0];
    }
    if (b.holidays) {
      await query('DELETE FROM library_holidays WHERE library_id = $1 AND holiday_date >= CURRENT_DATE', [req.params.id]);
      for (const h of b.holidays) {
        await query(`INSERT INTO library_holidays (library_id, organization_id, name, holiday_date, is_recurring) VALUES ($1,$2,$3,$4,$5)`,
          [req.params.id, orgOf(req), h.name ?? 'Holiday', h.date, h.is_recurring ?? false]);
      }
    }
    await logActivity(req, {
      action: 'library.updated', resourceType: 'library', resourceId: req.params.id, libraryId: req.params.id,
      oldValues: Object.fromEntries(cols.map(c => [c, before[c]])), newValues: b,
    });
    return sendSuccess(res, lib);
  } catch (err) { next(err); }
});

router.patch('/libraries/:id/status', async (req, res, next) => {
  try {
    const before = await ownLibrary(req, req.params.id!);
    const { status } = z.object({ status: z.enum(['active', 'inactive']) }).parse(req.body);
    const { rows } = await query(`UPDATE libraries SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING id, name, status::text AS status`, [req.params.id, status]);
    await logActivity(req, { action: status === 'active' ? 'library.activated' : 'library.deactivated', resourceType: 'library', resourceId: req.params.id, libraryId: req.params.id, oldValues: { status: before.status }, newValues: { status } });
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

// Holidays
router.get('/libraries/:id/holidays', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query(`SELECT id, name, holiday_date::text AS date, is_recurring FROM library_holidays WHERE library_id = $1 ORDER BY holiday_date`, [req.params.id]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});
router.post('/libraries/:id/holidays', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const h = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().min(1).max(80), is_recurring: z.boolean().optional() }).parse(req.body);
    const { rows } = await query(`INSERT INTO library_holidays (library_id, organization_id, name, holiday_date, is_recurring) VALUES ($1,$2,$3,$4,$5)
      RETURNING id, name, holiday_date::text AS date, is_recurring`, [req.params.id, orgOf(req), h.name, h.date, h.is_recurring ?? false]);
    await logActivity(req, { action: 'library.holiday_added', resourceType: 'library_holiday', resourceId: rows[0].id, libraryId: req.params.id, newValues: h });
    return sendSuccess(res, rows[0], 'Holiday added', 201);
  } catch (err) { next(err); }
});
router.delete('/libraries/:id/holidays/:holidayId', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query('DELETE FROM library_holidays WHERE id = $1 AND library_id = $2 RETURNING id, name, holiday_date::text AS date', [req.params.holidayId, req.params.id]);
    if (!rows[0]) throw new NotFoundError('Holiday');
    await logActivity(req, { action: 'library.holiday_removed', resourceType: 'library_holiday', resourceId: rows[0].id, libraryId: req.params.id, oldValues: rows[0] });
    return sendSuccess(res, { deleted: true });
  } catch (err) { next(err); }
});

// O3 tabs
router.get('/libraries/:id/students', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query(
      `SELECT DISTINCT ON (m.id) m.id, m.membership_number AS student_id, m.full_name, m.phone, m.email, m.avatar_url,
              f.name AS floor_name, s.seat_number, st.name AS shift_name, ms.end_date::text AS expiry_date,
              ${MEMBERSHIP_STATUS('$2')} AS membership_status
       FROM members m
       LEFT JOIN memberships ms ON ms.member_id = m.id
       LEFT JOIN seats s ON s.id = ms.seat_id LEFT JOIN floors f ON f.id = s.floor_id
       LEFT JOIN shift_templates st ON st.id = ms.shift_template_id
       WHERE m.library_id = $1 AND m.deleted_at IS NULL
       ORDER BY m.id, (ms.status = 'active') DESC, ms.end_date DESC NULLS LAST`, [req.params.id, todayIST()]);
    rows.sort((a: any, b: any) => a.full_name.localeCompare(b.full_name));
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.get('/libraries/:id/librarians', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query(
      `SELECT sm.id, sm.profile_id, COALESCE(p.full_name, sm.full_name) AS full_name, COALESCE(p.phone, sm.phone) AS phone,
              COALESCE(p.email, sm.email) AS email, p.avatar_url, sm.employee_id, sm.join_date::text AS joining_date,
              (sm.is_active AND COALESCE(p.is_active, true)) AS is_active, p.last_login_at
       FROM staff_members sm LEFT JOIN profiles p ON p.id = sm.profile_id
       WHERE sm.library_id = $1 ORDER BY sm.is_active DESC, full_name`, [req.params.id]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.get('/libraries/:id/revenue', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { from, to } = dateRange(req.query);
    const [payments, pending] = await Promise.all([
      query(
        `SELECT pt.id, pt.receipt_number, m.full_name AS student_name, pt.payment_date, ${COLLECTED}::float AS amount,
                pt.payment_method::text AS method, pt.transaction_type, rp.full_name AS recorded_by
         FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id
         LEFT JOIN members m ON m.id = pt.member_id LEFT JOIN profiles rp ON rp.id = pt.collected_by
         WHERE b.library_id = $1 AND pt.status = 'completed' AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3
         ORDER BY pt.payment_date DESC LIMIT 200`, [req.params.id, from, to]),
      query(
        `SELECT fr.id AS fee_record_id, m.full_name AS student_name, m.membership_number AS student_id, fr.description,
                fr.amount_due::float AS total, fr.paid, fr.balance, fr.due_date::text AS due_date
         FROM (${FEE_BALANCES}) fr JOIN members m ON m.id = fr.member_id
         WHERE fr.library_id = $1 AND fr.balance > 0 ORDER BY fr.due_date`, [req.params.id]),
    ]);
    const collected = payments.rows.reduce((s: number, r: any) => s + r.amount, 0);
    const outstanding = pending.rows.reduce((s: number, r: any) => s + r.balance, 0);
    return sendSuccess(res, { range: { from, to }, collected: Math.round(collected * 100) / 100, outstanding: Math.round(outstanding * 100) / 100, payments: payments.rows, pending_fees: pending.rows });
  } catch (err) { next(err); }
});

router.get('/libraries/:id/expenses', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { from, to } = dateRange(req.query);
    const { rows } = await query(
      `SELECT e.id, e.expense_no, e.title, e.category, e.amount::float AS amount, e.expense_date::text AS expense_date, e.status, e.payment_status, p.full_name AS submitted_by
       FROM expenses e LEFT JOIN profiles p ON p.id = COALESCE(e.submitted_by, e.created_by)
       WHERE e.library_id = $1 AND e.expense_date BETWEEN $2 AND $3 ORDER BY e.expense_date DESC`, [req.params.id, from, to]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.get('/libraries/:id/attendance', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : todayIST();
    const { rows } = await query(
      `SELECT ar.id, m.full_name AS student_name, m.membership_number AS student_id, st.name AS shift_name, ar.attendance_date::text AS date,
              ar.check_in_time, ar.status::text AS status, ar.verification, ar.distance_m, ar.failure_reason
       FROM attendance_records ar JOIN members m ON m.id = ar.member_id
       LEFT JOIN shift_templates st ON st.id = ar.shift_template_id
       WHERE m.library_id = $1 AND ar.attendance_date = $2 ORDER BY ar.check_in_time DESC NULLS LAST`, [req.params.id, date]);
    return sendSuccess(res, { date, records: rows });
  } catch (err) { next(err); }
});

export default router;
export type { Request };
