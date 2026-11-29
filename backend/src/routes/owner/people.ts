import { Router, Request } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/audit';
import { normalizeMobile } from '../../utils/phone';
import { sendExport } from '../../reports/export';
import { COLLECTED, FEE_BALANCES, MEMBERSHIP_STATUS, orgOf, ownLibrary, optUuid, paymentStatus, todayIST } from './common';

const router = Router();

const mobile = z.string().transform((v, ctx) => {
  const n = normalizeMobile(v);
  if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid 10-digit mobile number' });
  return n ?? '';
});

// ── Librarians (O5) ───────────────────────────────────────────────────────
const LIB_SELECT = `
  SELECT sm.id, sm.profile_id, COALESCE(p.full_name, sm.full_name) AS full_name, p.avatar_url,
         COALESCE(p.phone, sm.phone) AS phone, COALESCE(p.email, sm.email) AS email,
         sm.employee_id, sm.join_date::text AS joining_date, sm.library_id, l.name AS library_name,
         (sm.is_active AND COALESCE(p.is_active, true)) AS is_active, p.last_login_at, sm.created_at,
         'LBR-' || upper(substr(replace(sm.id::text,'-',''), 1, 6)) AS librarian_code
  FROM staff_members sm JOIN libraries l ON l.id = sm.library_id LEFT JOIN profiles p ON p.id = sm.profile_id`;

async function ownLibrarian(req: Request, id: string) {
  const { rows } = await query(`${LIB_SELECT} WHERE sm.id = $1 AND sm.organization_id = $2 AND sm.role::text IN ('librarian','branch_manager','staff')`, [id, orgOf(req)]);
  if (!rows[0]) throw new NotFoundError('Librarian');
  return rows[0];
}

router.get('/librarians', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = req.query.status === 'active' ? true : req.query.status === 'inactive' ? false : null;
    const { rows } = await query(
      `${LIB_SELECT} WHERE sm.organization_id = $1 AND sm.role::text IN ('librarian','branch_manager','staff')
         AND ($2::uuid IS NULL OR sm.library_id = $2)
         AND ($3 = '' OR COALESCE(p.full_name, sm.full_name) ILIKE '%'||$3||'%' OR COALESCE(p.phone, sm.phone) LIKE '%'||$3||'%' OR sm.employee_id ILIKE '%'||$3||'%')
         AND ($4::boolean IS NULL OR (sm.is_active AND COALESCE(p.is_active, true)) = $4)
       ORDER BY (sm.is_active AND COALESCE(p.is_active, true)) DESC, full_name`,
      [orgOf(req), optUuid(req.query.library_id), search, status]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

const createLibrarian = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: mobile,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('').transform(() => undefined)),
  password: z.string().min(8).max(200),
  avatar_url: z.string().trim().max(500).optional(),
  employee_id: z.string().trim().max(40).optional(),
  library_id: z.string().uuid(),
  joining_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  is_active: z.boolean().optional(),
});

router.post('/librarians', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const b = createLibrarian.parse(req.body);
    await ownLibrary(req, b.library_id);
    const taken = await query('SELECT id FROM profiles WHERE phone = $1', [b.phone]);
    if (taken.rows.length) throw new ConflictError('Mobile number already registered');
    if (b.email) {
      const e = await query('SELECT id FROM profiles WHERE lower(email) = $1', [b.email]);
      if (e.rows.length) throw new ConflictError('Email already registered');
    }
    await client.query('BEGIN');
    const active = b.is_active ?? true;
    const { rows: p } = await client.query(
      `INSERT INTO profiles (full_name, phone, email, password_hash, role, organization_id, avatar_url, is_active)
       VALUES ($1,$2,$3,$4,'librarian',$5,$6,$7) RETURNING id`,
      [b.full_name, b.phone, b.email ?? null, await bcrypt.hash(b.password, 12), orgOf(req), b.avatar_url ?? null, active]);
    const { rows: s } = await client.query(
      `INSERT INTO staff_members (profile_id, organization_id, library_id, employee_id, full_name, email, phone, role, join_date, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'librarian',$8,$9) RETURNING id`,
      [p[0].id, orgOf(req), b.library_id, b.employee_id ?? null, b.full_name, b.email ?? null, b.phone, b.joining_date ?? todayIST(), active]);
    await logActivity(client, { action: 'librarian.created', resourceType: 'librarian', resourceId: s[0].id, libraryId: b.library_id,
      newValues: { full_name: b.full_name, phone: b.phone, library_id: b.library_id } }, req);
    await client.query('COMMIT');
    const out = await ownLibrarian(req, s[0].id);
    return sendSuccess(res, { ...out, login: { identifier: b.phone, password: b.password } }, 'Librarian created', 201);
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); } finally { client.release(); }
});

router.get('/librarians/:id', async (req, res, next) => {
  try {
    const l = await ownLibrarian(req, req.params.id!);
    const pid = l.profile_id;
    const [sessions, stats, activity] = await Promise.all([
      query(`SELECT device, ip, created_at, last_seen_at, revoked_at FROM user_sessions WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 15`, [pid]),
      query(
        `SELECT
          (SELECT COUNT(*) FROM payment_transactions pt WHERE pt.collected_by = $1 AND pt.status = 'completed' AND pt.transaction_type <> 'refund')::int AS payments_recorded,
          (SELECT COALESCE(SUM(${COLLECTED}),0)::float FROM payment_transactions pt WHERE pt.collected_by = $1 AND pt.status = 'completed') AS total_collection,
          (SELECT COUNT(*) FROM expenses e WHERE COALESCE(e.submitted_by, e.created_by) = $1)::int AS expenses_submitted,
          (SELECT COALESCE(SUM(amount),0)::float FROM expenses e WHERE COALESCE(e.submitted_by, e.created_by) = $1) AS expenses_amount,
          (SELECT COUNT(DISTINCT m.id) FROM members m WHERE m.library_id = $2 AND m.deleted_at IS NULL)::int AS students_managed,
          (SELECT COUNT(*) FROM booking_requests br WHERE br.decided_by = $1 AND br.status = 'approved')::int AS booking_approvals`,
        [pid, l.library_id]),
      query(`SELECT action, resource_type, new_values, created_at FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`, [pid]),
    ]);
    return sendSuccess(res, { ...l, login_activity: sessions.rows, stats: stats.rows[0], recent_activity: activity.rows });
  } catch (err) { next(err); }
});

router.patch('/librarians/:id', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const before = await ownLibrarian(req, req.params.id!);
    const b = z.object({
      full_name: z.string().trim().min(2).max(120).optional(),
      email: z.string().trim().toLowerCase().email().nullable().optional(),
      avatar_url: z.string().trim().max(500).nullable().optional(),
      employee_id: z.string().trim().max(40).nullable().optional(),
      library_id: z.string().uuid().optional(),
      joining_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      is_active: z.boolean().optional(),
    }).parse(req.body);
    if (b.library_id) await ownLibrary(req, b.library_id);
    await client.query('BEGIN');
    await client.query(
      `UPDATE staff_members SET full_name = COALESCE($2, full_name), email = CASE WHEN $3::boolean THEN $4 ELSE email END,
         employee_id = CASE WHEN $5::boolean THEN $6 ELSE employee_id END, library_id = COALESCE($7, library_id),
         join_date = COALESCE($8::date, join_date), is_active = COALESCE($9, is_active), updated_at = NOW() WHERE id = $1`,
      [req.params.id, b.full_name ?? null, b.email !== undefined, b.email ?? null, b.employee_id !== undefined, b.employee_id ?? null,
        b.library_id ?? null, b.joining_date ?? null, b.is_active ?? null]);
    if (before.profile_id) {
      await client.query(
        `UPDATE profiles SET full_name = COALESCE($2, full_name), email = CASE WHEN $3::boolean THEN $4 ELSE email END,
           avatar_url = CASE WHEN $5::boolean THEN $6 ELSE avatar_url END, is_active = COALESCE($7, is_active), updated_at = NOW() WHERE id = $1`,
        [before.profile_id, b.full_name ?? null, b.email !== undefined, b.email ?? null, b.avatar_url !== undefined, b.avatar_url ?? null, b.is_active ?? null]);
      if (b.is_active === false) await client.query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL', [before.profile_id]);
    }
    const action = b.is_active === false ? 'librarian.deactivated' : b.is_active === true && !before.is_active ? 'librarian.activated'
      : b.library_id && b.library_id !== before.library_id ? 'librarian.reassigned' : 'librarian.updated';
    await logActivity(client, { action, resourceType: 'librarian', resourceId: req.params.id, libraryId: b.library_id ?? before.library_id,
      oldValues: Object.fromEntries(Object.keys(b).map(k => [k, before[k === 'joining_date' ? 'joining_date' : k]])), newValues: b }, req);
    await client.query('COMMIT');
    return sendSuccess(res, await ownLibrarian(req, req.params.id!));
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); } finally { client.release(); }
});

router.post('/librarians/:id/reset-password', async (req, res, next) => {
  try {
    const l = await ownLibrarian(req, req.params.id!);
    if (!l.profile_id) throw new AppError('This librarian has no login account', 400, 'VALIDATION_ERROR');
    const { new_password } = z.object({ new_password: z.string().min(8).max(200) }).parse(req.body);
    await query('UPDATE profiles SET password_hash = $2, updated_at = NOW() WHERE id = $1', [l.profile_id, await bcrypt.hash(new_password, 12)]);
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL', [l.profile_id]);
    await logActivity(req, { action: 'librarian.password_reset', resourceType: 'librarian', resourceId: l.id, libraryId: l.library_id });
    return sendSuccess(res, { reset: true, login: { identifier: l.phone, password: new_password } }, 'Password reset');
  } catch (err) { next(err); }
});

// ── Students (O6) ─────────────────────────────────────────────────────────
/** One row per member: latest membership (active first), seat/floor/shift and fee totals. */
async function studentRows(req: Request, memberId?: string) {
  const q = req.query;
  const search = typeof q.search === 'string' ? q.search.trim() : '';
  const { rows } = await query(
    `WITH fees AS (
       SELECT fr.member_id, SUM(fr.amount_due)::float AS total_due, SUM(fr.paid)::float AS paid, SUM(fr.balance)::float AS balance
       FROM (${FEE_BALANCES}) fr WHERE fr.organization_id = $1 GROUP BY fr.member_id)
     SELECT * FROM (
       SELECT DISTINCT ON (m.id) m.id, m.profile_id, m.membership_number AS student_id, COALESCE(p.student_code, m.membership_number) AS student_code,
              m.full_name, COALESCE(m.avatar_url, p.avatar_url) AS avatar_url, m.phone, COALESCE(m.email, p.email) AS email,
              m.library_id, l.name AS library_name, f.id AS floor_id, f.name AS floor_name, s.seat_number, st.id AS shift_id, st.name AS shift_name,
              m.status::text AS account_status, ms.id AS membership_id, ms.membership_no, ms.end_date::text AS expiry_date,
              ${MEMBERSHIP_STATUS('$2')} AS membership_status,
              COALESCE(fees.total_due,0) AS total_due, COALESCE(fees.paid,0) AS paid, COALESCE(fees.balance,0) AS balance, m.created_at
       FROM members m JOIN libraries l ON l.id = m.library_id
       LEFT JOIN profiles p ON p.id = m.profile_id
       LEFT JOIN memberships ms ON ms.member_id = m.id
       LEFT JOIN seats s ON s.id = ms.seat_id LEFT JOIN floors f ON f.id = s.floor_id
       LEFT JOIN shift_templates st ON st.id = ms.shift_template_id
       LEFT JOIN fees ON fees.member_id = m.id
       WHERE m.organization_id = $1 AND m.deleted_at IS NULL AND ($3::uuid IS NULL OR m.id = $3)
       ORDER BY m.id, (ms.status = 'active' AND ms.end_date >= $2::date) DESC, ms.end_date DESC NULLS LAST
     ) x
     WHERE ($4::uuid IS NULL OR x.library_id = $4) AND ($5::uuid IS NULL OR x.floor_id = $5) AND ($6::uuid IS NULL OR x.shift_id = $6)
       AND ($7 = '' OR x.full_name ILIKE '%'||$7||'%' OR x.phone LIKE '%'||$7||'%' OR x.student_id ILIKE '%'||$7||'%' OR x.student_code ILIKE '%'||$7||'%')
     ORDER BY x.full_name`,
    [orgOf(req), todayIST(), memberId ?? null, optUuid(q.library_id), optUuid(q.floor_id), optUuid(q.shift_id), search]);
  let out = rows.map((r: any) => ({ ...r, payment_status: paymentStatus(r.total_due, r.paid), account_status: r.account_status === 'suspended' ? 'suspended' : 'active' }));
  if (typeof q.membership_status === 'string' && q.membership_status) out = out.filter((r: any) => r.membership_status === q.membership_status || (q.membership_status === 'suspended' && r.account_status === 'suspended'));
  if (typeof q.payment_status === 'string' && q.payment_status) out = out.filter((r: any) => r.payment_status === q.payment_status);
  return out;
}

router.get('/students/export', async (req, res, next) => {
  try {
    const rows = await studentRows(req);
    return sendExport(res, {
      title: 'Students', format: String(req.query.format ?? 'xlsx'),
      filters: { library: req.query.library_id, membership: req.query.membership_status, payment: req.query.payment_status, search: req.query.search },
      columns: [
        { key: 'student_code', label: 'Student ID' }, { key: 'full_name', label: 'Name' }, { key: 'phone', label: 'Mobile' },
        { key: 'library_name', label: 'Library' }, { key: 'floor_name', label: 'Floor' }, { key: 'seat_number', label: 'Seat' },
        { key: 'shift_name', label: 'Shift' }, { key: 'membership_status', label: 'Membership' }, { key: 'payment_status', label: 'Payment' },
        { key: 'balance', label: 'Outstanding', type: 'money' },
      ],
      rows, totals: { balance: rows.reduce((s: number, r: any) => s + r.balance, 0) },
    });
  } catch (err) { next(err); }
});

router.get('/students', async (req, res, next) => {
  try { return sendSuccess(res, await studentRows(req)); } catch (err) { next(err); }
});

router.get('/students/:id', async (req, res, next) => {
  try {
    const [base] = await studentRows(Object.assign(Object.create(req), { query: {} }) as Request, req.params.id);
    if (!base) throw new NotFoundError('Student');
    const { rows: prof } = await query(
      `SELECT m.date_of_birth::text AS date_of_birth, m.address, m.emergency_contact_name, m.emergency_contact_phone, m.registration_date::text AS registration_date,
              COALESCE(p.education, p.education_level) AS education, p.school_college, p.course,
              COALESCE(m.emergency_contact_name, p.emergency_contact_name) AS emergency_name, COALESCE(m.emergency_contact_phone, p.emergency_contact_phone) AS emergency_phone
       FROM members m LEFT JOIN profiles p ON p.id = m.profile_id WHERE m.id = $1`, [req.params.id]);
    const [memberships, bookings, payments, attendance, complaints] = await Promise.all([
      query(`SELECT ms.id, ms.membership_no, mp.name AS plan_name, ms.start_date::text AS start_date, ms.end_date::text AS end_date,
               ms.agreed_fee::float AS agreed_fee, ms.status::text AS status, s.seat_number, st.name AS shift_name
             FROM memberships ms LEFT JOIN membership_plans mp ON mp.id = ms.plan_id LEFT JOIN seats s ON s.id = ms.seat_id
             LEFT JOIN shift_templates st ON st.id = ms.shift_template_id WHERE ms.member_id = $1 ORDER BY ms.start_date DESC`, [req.params.id]),
      query(`SELECT br.id, br.request_no, br.kind, br.status, br.price::float AS price, br.created_at, s.seat_number, st.name AS shift_name, mp.name AS plan_name
             FROM booking_requests br LEFT JOIN seats s ON s.id = br.seat_id LEFT JOIN shift_templates st ON st.id = br.shift_id
             LEFT JOIN membership_plans mp ON mp.id = br.plan_id
             WHERE br.member_id = $1 OR (br.profile_id = $2 AND br.organization_id = $3) ORDER BY br.created_at DESC`, [req.params.id, base.profile_id, orgOf(req)]),
      query(`SELECT pt.id, pt.receipt_number, pt.payment_date, pt.amount::float AS amount, pt.transaction_type, pt.payment_method::text AS method, p.full_name AS recorded_by
             FROM payment_transactions pt LEFT JOIN profiles p ON p.id = pt.collected_by WHERE pt.member_id = $1 AND pt.status = 'completed' ORDER BY pt.payment_date DESC`, [req.params.id]),
      query(`SELECT ar.id, ar.attendance_date::text AS date, ar.check_in_time, ar.status::text AS status, ar.verification, st.name AS shift_name
             FROM attendance_records ar LEFT JOIN shift_templates st ON st.id = ar.shift_template_id WHERE ar.member_id = $1 ORDER BY ar.attendance_date DESC LIMIT 60`, [req.params.id]),
      query(`SELECT id, ticket_no, title, category, priority, status, created_at FROM complaints WHERE member_id = $1 ORDER BY created_at DESC`, [req.params.id]),
    ]);
    return sendSuccess(res, {
      ...base, ...prof[0],
      emergency_contact_name: prof[0]?.emergency_name ?? null, emergency_contact_phone: prof[0]?.emergency_phone ?? null,
      membership_history: memberships.rows, booking_history: bookings.rows, payment_history: payments.rows,
      attendance_history: attendance.rows, complaint_history: complaints.rows,
    });
  } catch (err) { next(err); }
});

router.patch('/students/:id', async (req, res, next) => {
  try {
    const { rows: ex } = await query('SELECT * FROM members WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [req.params.id, orgOf(req)]);
    if (!ex[0]) throw new NotFoundError('Student');
    const b = z.object({
      full_name: z.string().trim().min(2).max(120).optional(),
      email: z.string().trim().email().nullable().optional(),
      address: z.string().trim().max(300).nullable().optional(),
      emergency_contact_name: z.string().trim().max(120).nullable().optional(),
      emergency_contact_phone: z.string().trim().max(20).nullable().optional(),
      date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      avatar_url: z.string().trim().max(500).nullable().optional(),
      status: z.enum(['active', 'suspended']).optional(),
    }).parse(req.body);
    const cols = Object.keys(b).filter(k => (b as any)[k] !== undefined);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    await query(`UPDATE members SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}, updated_at = NOW() WHERE id = $1`, [req.params.id, ...cols.map(c => (b as any)[c])]);
    const action = b.status === 'suspended' ? 'student.suspended' : b.status === 'active' && ex[0].status === 'suspended' ? 'student.activated' : 'student.updated';
    await logActivity(req, { action, resourceType: 'student', resourceId: req.params.id, libraryId: ex[0].library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, ex[0][c]])), newValues: { ...b, student_name: ex[0].full_name } });
    const [out] = await studentRows(Object.assign(Object.create(req), { query: {} }) as Request, req.params.id);
    return sendSuccess(res, out);
  } catch (err) { next(err); }
});

export default router;
