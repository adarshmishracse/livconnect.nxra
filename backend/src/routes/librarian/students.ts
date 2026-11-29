import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { normalizeMobile } from '../../utils/phone';
import { addDays, istNow } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { sendExport } from '../../reports/export';
import { allocateMembership, assertSeatFree, libraryFor, lockSeatShift, myLibraryIds, myMember, quotePrice, ensureMember } from './core';
import {
  EXPIRING_DAYS, FEE_PAID_SQL, MEMBERSHIP_DISPLAY_SQL, feeTotals, money, notifyStudent, optText, requireText, positiveAmount,
} from './shared';

const router = Router();
const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

/** Current membership per member: active/pending/suspended first, then the latest. */
const CURRENT_MS = `
  LEFT JOIN LATERAL (
    SELECT ms.*, ${MEMBERSHIP_DISPLAY_SQL('ms')} AS display_status
    FROM memberships ms WHERE ms.member_id = m.id
    ORDER BY (ms.status::text IN ('active','pending','suspended')) DESC, ms.end_date DESC LIMIT 1
  ) cur ON true
  LEFT JOIN LATERAL (
    SELECT COALESCE(SUM(fr.amount_due),0)::float AS due, COALESCE(SUM(${FEE_PAID_SQL}),0)::float AS paid
    FROM fee_records fr WHERE fr.membership_id = cur.id
  ) fee ON true
  LEFT JOIN seats seat ON seat.id = cur.seat_id
  LEFT JOIN floors fl ON fl.id = seat.floor_id
  LEFT JOIN shift_templates sh ON sh.id = cur.shift_template_id
  LEFT JOIN profiles p ON p.id = m.profile_id`;

const PAY_STATUS_SQL = `CASE WHEN cur.id IS NULL THEN NULL WHEN fee.due <= 0 OR fee.paid >= fee.due - 0.009 THEN 'paid'
                             WHEN fee.paid > 0 THEN 'partial' ELSE 'pending' END`;

const STUDENT_COLS = `
  m.id, m.id AS member_id, m.profile_id, COALESCE(p.student_code, m.membership_number) AS student_id, m.membership_number,
  m.full_name AS name, COALESCE(m.avatar_url, p.avatar_url) AS photo, m.phone AS mobile, m.email, m.status::text AS student_status,
  seat.seat_number, fl.name AS floor, fl.id AS floor_id, sh.name AS shift, sh.id AS shift_id,
  cur.id AS membership_id, cur.membership_no, COALESCE(cur.display_status, 'none') AS membership_status, cur.end_date AS membership_expiry,
  ${PAY_STATUS_SQL} AS payment_status, fee.due::float AS total_fee, fee.paid::float AS amount_paid,
  GREATEST(fee.due - fee.paid, 0)::float AS remaining`;

// ── L3 Student listing / export ──────────────────────────────────────────
router.get('/students', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const q = req.query as Record<string, string | undefined>;
  const params: any[] = [lib.id];
  const where = ['m.library_id = $1', 'm.deleted_at IS NULL'];
  const add = (sql: string, v: any) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (q.search) add(`(m.full_name ILIKE '%' || ? || '%' OR m.phone LIKE '%' || $${params.length + 1} || '%' OR m.membership_number ILIKE '%' || $${params.length + 1} || '%' OR p.student_code ILIKE '%' || $${params.length + 1} || '%')`, q.search.trim());
  if (q.floor_id) add('fl.id = ?', q.floor_id);
  if (q.shift_id) add('sh.id = ?', q.shift_id);
  if (q.membership_status) add(`COALESCE(cur.display_status,'none') = ?`, q.membership_status);
  if (q.payment_status) add(`${PAY_STATUS_SQL} = ?`, q.payment_status);
  if (q.status) add('m.status::text = ?', q.status);
  const { rows } = await query(
    `SELECT ${STUDENT_COLS} FROM members m ${CURRENT_MS} WHERE ${where.join(' AND ')} ORDER BY m.full_name LIMIT 1000`, params);
  if (q.format === 'xlsx' || q.format === 'pdf') {
    return sendExport(res, {
      title: `Students — ${lib.name}`,
      columns: [
        { key: 'student_id', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'mobile', label: 'Mobile' },
        { key: 'email', label: 'Email' }, { key: 'floor', label: 'Floor' }, { key: 'seat_number', label: 'Seat' },
        { key: 'shift', label: 'Shift' }, { key: 'membership_status', label: 'Membership' }, { key: 'payment_status', label: 'Payment' },
        { key: 'remaining', label: 'Remaining', type: 'money' },
      ],
      rows, totals: { name: `${rows.length} students`, remaining: money(rows.reduce((s, r) => s + Number(r.remaining ?? 0), 0)) },
      format: q.format,
    } as any);
  }
  sendSuccess(res, rows);
}));

// ── Add student (creates/links the student's account; optional seat + shift + plan) ──
router.post('/students', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const b = req.body ?? {};
  const fullName = requireText(b.full_name, 'Full name', 2, 120);
  const phone = normalizeMobile(b.phone ?? b.mobile ?? '');
  if (!phone) throw new AppError('Enter a valid 10-digit mobile number', 400, 'VALIDATION_ERROR');
  const email = optText(b.email, 160)?.toLowerCase() ?? null;
  const wantsSeat = b.seat_id || b.shift_id || b.plan_id;
  if (wantsSeat && !(b.seat_id && b.shift_id && b.plan_id)) throw new AppError('Choose seat, shift and plan together', 400, 'VALIDATION_ERROR');

  const result = await withTransaction(async (db) => {
    let tempPassword: string | null = null;
    const { rows: existing } = await db.query('SELECT id, role FROM profiles WHERE phone=$1', [phone]);
    let profileId: string;
    if (existing[0]) {
      if (existing[0].role !== 'member') throw new ConflictError('This mobile number belongs to a staff/owner account');
      profileId = existing[0].id;
    } else {
      if (email) {
        const { rows: e } = await db.query('SELECT 1 FROM profiles WHERE lower(email)=$1', [email]);
        if (e[0]) throw new ConflictError('Email already registered');
      }
      tempPassword = crypto.randomBytes(6).toString('base64').replace(/[^a-zA-Z0-9]/g, 'x').slice(0, 8);
      const hash = await bcrypt.hash(tempPassword, 12);
      const { rows: p } = await db.query(
        `INSERT INTO profiles (full_name, phone, email, password_hash, role, avatar_url, education, school_college, course,
           emergency_contact_name, emergency_contact_phone, date_of_birth, student_code)
         VALUES ($1,$2,$3,$4,'member',$5,$6,$7,$8,$9,$10,$11,'STU-' || lpad(nextval('student_code_seq')::text, 6, '0')) RETURNING id`,
        [fullName, phone, email, hash, b.avatar_url ?? b.profile_photo ?? null, optText(b.education, 200), optText(b.school_college, 200),
          optText(b.course, 200), optText(b.emergency_contact_name, 120), optText(b.emergency_contact_phone, 20), b.date_of_birth || null]);
      profileId = p[0].id;
    }
    const member = await ensureMember(db, { profileId, libraryId: lib.id, branchId: lib.branch_id, orgId: lib.organization_id });
    let allocation = null;
    if (wantsSeat) {
      const { rows: plan } = await db.query('SELECT id, duration_days FROM membership_plans WHERE id=$1 AND library_id=$2 AND is_active', [b.plan_id, lib.id]);
      if (!plan[0]) throw new NotFoundError('Membership plan');
      await checkSeatShiftInLibrary(db, lib.branch_id, b.seat_id, b.shift_id);
      const price = await quotePrice(db, { seatId: b.seat_id, shiftId: b.shift_id, planId: b.plan_id, date: istNow().date });
      allocation = await allocateMembership(db, {
        orgId: lib.organization_id, libraryId: lib.id, branchId: lib.branch_id, profileId, memberId: member.id,
        seatId: b.seat_id, shiftId: b.shift_id, planId: b.plan_id, durationDays: plan[0].duration_days, price, actorId: req.user!.id,
      });
    }
    await logActivity(db, { action: 'student.create', resourceType: 'member', resourceId: member.id, libraryId: lib.id, newValues: { full_name: fullName, phone } }, req);
    return { member, temp_password: tempPassword, allocation };
  });
  sendSuccess(res, {
    student: { id: result.member.id, name: result.member.full_name, mobile: result.member.phone, student_id: result.member.membership_number },
    login: result.temp_password ? { identifier: phone, temporary_password: result.temp_password } : null,
    membership: result.allocation ? { id: result.allocation.membership.id, seat_number: result.allocation.seat_number, start_date: result.allocation.start_date, end_date: result.allocation.end_date } : null,
  }, 'Student added', 201);
}));

export async function checkSeatShiftInLibrary(db: { query: any }, branchId: string, seatId: string, shiftId: string) {
  const { rows } = await db.query(
    `SELECT (SELECT 1 FROM seats WHERE id=$1 AND branch_id=$3) AS seat_ok, (SELECT 1 FROM shift_templates WHERE id=$2 AND branch_id=$3) AS shift_ok`,
    [seatId, shiftId, branchId]);
  if (!rows[0].seat_ok) throw new NotFoundError('Seat');
  if (!rows[0].shift_ok) throw new NotFoundError('Shift');
}

// ── L4 Student details ───────────────────────────────────────────────────
router.get('/students/:id', wrap(async (req, res) => {
  const m = await myMember(req, req.params.id!);
  const [{ rows: base }, { rows: p }, fees, { rows: memberships }, { rows: bookings }, { rows: attendance }, { rows: payments }, { rows: complaints }] = await Promise.all([
    query(`SELECT ${STUDENT_COLS}, cur.start_date AS membership_start, cur.agreed_fee::float AS agreed_fee, l.name AS library_name
           FROM members m ${CURRENT_MS} JOIN libraries l ON l.id=m.library_id WHERE m.id=$1`, [m.id]),
    query(`SELECT education, school_college, course, date_of_birth, emergency_contact_name, emergency_contact_phone FROM profiles WHERE id=$1`, [m.profile_id]),
    feeTotals(null, { memberId: m.id }),
    query(
      `SELECT ms.id, ms.membership_no, mp.name AS plan, mp.duration_days, ms.start_date, ms.end_date, ${MEMBERSHIP_DISPLAY_SQL('ms')} AS status,
              s.seat_number, sh.name AS shift, ms.agreed_fee::float AS agreed_fee, ms.cancel_reason
       FROM memberships ms LEFT JOIN membership_plans mp ON mp.id=ms.plan_id LEFT JOIN seats s ON s.id=ms.seat_id
       LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id WHERE ms.member_id=$1 ORDER BY ms.start_date DESC`, [m.id]),
    query(
      `SELECT b.id, b.request_no, b.kind, b.status, b.price::float AS price, b.approved_price::float AS approved_price, s.seat_number,
              sh.name AS shift, b.duration_days, b.created_at, b.decided_at, b.decision_reason
       FROM booking_requests b LEFT JOIN seats s ON s.id=b.seat_id LEFT JOIN shift_templates sh ON sh.id=b.shift_id
       WHERE b.library_id=$1 AND b.profile_id=$2 ORDER BY b.created_at DESC`, [m.library_id, m.profile_id]),
    query(
      `SELECT ar.id, ar.attendance_date, ar.check_in_time, ar.status::text AS status, ar.verification, ar.distance_m, ar.failure_reason, sh.name AS shift
       FROM attendance_records ar LEFT JOIN shift_templates sh ON sh.id=ar.shift_template_id
       WHERE ar.member_id=$1 ORDER BY ar.attendance_date DESC, ar.check_in_time DESC LIMIT 60`, [m.id]),
    query(
      `SELECT pt.id, pt.receipt_number, pt.payment_date, pt.amount::float AS amount, pt.payment_method::text AS method, pt.transaction_type,
              pr.full_name AS recorded_by
       FROM payment_transactions pt LEFT JOIN profiles pr ON pr.id=pt.collected_by WHERE pt.member_id=$1 AND pt.status='completed'
       ORDER BY pt.payment_date DESC`, [m.id]),
    query(`SELECT id, ticket_no, title, category, priority, status, created_at FROM complaints WHERE member_id=$1 ORDER BY created_at DESC`, [m.id]),
  ]);
  const s = base[0];
  sendSuccess(res, {
    personal: {
      id: m.id, name: s.name, student_id: s.student_id, photo: s.photo, mobile: s.mobile, email: s.email, status: s.student_status,
      education: p[0]?.education ?? null, school_college: p[0]?.school_college ?? null, course: p[0]?.course ?? null,
      date_of_birth: p[0]?.date_of_birth ?? m.date_of_birth ?? null,
      emergency_contact: { name: p[0]?.emergency_contact_name ?? m.emergency_contact_name, phone: p[0]?.emergency_contact_phone ?? m.emergency_contact_phone },
      registration_date: m.registration_date ?? m.created_at,
    },
    library: {
      library: s.library_name, floor: s.floor, seat: s.seat_number, shift: s.shift, membership_id: s.membership_id, membership_no: s.membership_no,
      membership_status: s.membership_status, membership_start: s.membership_start, membership_expiry: s.membership_expiry, agreed_fee: s.agreed_fee,
    },
    payment: { total_fee: fees.total_fee, amount_paid: fees.amount_paid, remaining: fees.remaining, payment_status: fees.payment_status, last_payment_date: fees.last_payment_date },
    attendance: attendance.slice(0, 15),
    history: { memberships, bookings, attendance, payments, complaints },
  });
}));

router.patch('/students/:id', wrap(async (req, res) => {
  const m = await myMember(req, req.params.id!);
  const b = req.body ?? {};
  const memberCols: Record<string, any> = {};
  const profileCols: Record<string, any> = {};
  if (b.full_name !== undefined) memberCols.full_name = profileCols.full_name = requireText(b.full_name, 'Full name', 2, 120);
  if (b.email !== undefined) memberCols.email = optText(b.email, 160)?.toLowerCase() ?? null;
  if (b.avatar_url !== undefined || b.profile_photo !== undefined) memberCols.avatar_url = profileCols.avatar_url = b.avatar_url ?? b.profile_photo;
  for (const k of ['emergency_contact_name', 'emergency_contact_phone']) if (b[k] !== undefined) memberCols[k] = profileCols[k] = optText(b[k], 120);
  for (const k of ['education', 'school_college', 'course']) if (b[k] !== undefined) profileCols[k] = optText(b[k], 200);
  if (b.date_of_birth !== undefined) memberCols.date_of_birth = profileCols.date_of_birth = b.date_of_birth || null;
  if (!Object.keys(memberCols).length && !Object.keys(profileCols).length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  await withTransaction(async (db) => {
    if (Object.keys(memberCols).length) {
      const keys = Object.keys(memberCols);
      await db.query(`UPDATE members SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')}, updated_at=NOW() WHERE id=$1`, [m.id, ...keys.map(k => memberCols[k])]);
    }
    if (m.profile_id && Object.keys(profileCols).length) {
      const keys = Object.keys(profileCols);
      await db.query(`UPDATE profiles SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')}, updated_at=NOW() WHERE id=$1`, [m.profile_id, ...keys.map(k => profileCols[k])]);
    }
    await logActivity(db, { action: 'student.update', resourceType: 'member', resourceId: m.id, libraryId: m.library_id,
      oldValues: Object.fromEntries(Object.keys(memberCols).map(k => [k, m[k]])), newValues: { ...memberCols, ...profileCols } }, req);
  });
  sendSuccess(res, { id: m.id }, 'Student updated');
}));

for (const action of ['suspend', 'activate'] as const) {
  router.post(`/students/:id/${action}`, wrap(async (req, res) => {
    const m = await myMember(req, req.params.id!);
    const status = action === 'suspend' ? 'suspended' : 'active';
    if (action === 'suspend' && m.status === 'suspended') throw new ConflictError('Student is already suspended');
    await query(`UPDATE members SET status=$2, updated_at=NOW() WHERE id=$1`, [m.id, status]);
    await logActivity(req, { action: `student.${action}`, resourceType: 'member', resourceId: m.id, libraryId: m.library_id,
      oldValues: { status: m.status }, newValues: { status, reason: optText(req.body?.reason, 500) } });
    sendSuccess(res, { id: m.id, status }, action === 'suspend' ? 'Student suspended' : 'Student activated');
  }));
}

// ── L7 Memberships ───────────────────────────────────────────────────────
const MS_COLS = `
  ms.id, ms.membership_no, m.id AS member_id, m.full_name AS student_name, COALESCE(p.student_code, m.membership_number) AS student_id,
  mp.name AS plan, mp.duration_days, ms.start_date, ms.end_date AS expiry_date, s.seat_number, fl.name AS floor, sh.name AS shift,
  ms.agreed_fee::float AS agreed_fee, ${MEMBERSHIP_DISPLAY_SQL('ms')} AS status,
  EXISTS (SELECT 1 FROM booking_requests b WHERE b.membership_id=ms.id AND b.kind='renewal' AND b.status='pending') AS renewal_requested`;
const MS_FROM = `
  FROM memberships ms JOIN members m ON m.id=ms.member_id LEFT JOIN profiles p ON p.id=m.profile_id
  LEFT JOIN membership_plans mp ON mp.id=ms.plan_id LEFT JOIN seats s ON s.id=ms.seat_id LEFT JOIN floors fl ON fl.id=s.floor_id
  LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id`;

router.get('/memberships', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const status = req.query.status as string | undefined;
  const params: any[] = [lib.id];
  let filter = '';
  if (status === 'renewal_requested') filter = ` AND EXISTS (SELECT 1 FROM booking_requests b WHERE b.membership_id=ms.id AND b.kind='renewal' AND b.status='pending')`;
  else if (status) { params.push(status); filter = ` AND ${MEMBERSHIP_DISPLAY_SQL('ms')} = $2`; }
  if (req.query.search) { params.push(String(req.query.search)); filter += ` AND (m.full_name ILIKE '%' || $${params.length} || '%' OR ms.membership_no ILIKE '%' || $${params.length} || '%')`; }
  const { rows } = await query(`SELECT ${MS_COLS} ${MS_FROM} WHERE m.library_id=$1 AND m.deleted_at IS NULL ${filter} ORDER BY ms.end_date ASC LIMIT 500`, params);
  const { rows: counts } = await query(
    `SELECT ${MEMBERSHIP_DISPLAY_SQL('ms')} AS status, COUNT(*)::int AS n ${MS_FROM} WHERE m.library_id=$1 AND m.deleted_at IS NULL GROUP BY 1`, [lib.id]);
  sendSuccess(res, { items: rows, counts: Object.fromEntries(counts.map(c => [c.status, c.n])), expiring_days: EXPIRING_DAYS });
}));

async function myMembership(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT ms.*, m.library_id, m.profile_id, m.full_name, m.organization_id AS org_id, b.library_id AS lib_check
     FROM memberships ms JOIN members m ON m.id=ms.member_id JOIN library_branches b ON b.id=ms.branch_id
     WHERE ms.id=$1 AND m.library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Membership');
  return rows[0];
}

router.get('/memberships/:id', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  const [{ rows }, fees, { rows: payments }, { rows: lib }] = await Promise.all([
    query(`SELECT ${MS_COLS}, m.phone, m.email, ms.cancel_reason, ms.previous_membership_id ${MS_FROM} WHERE ms.id=$1`, [ms.id]),
    feeTotals(null, { membershipId: ms.id }),
    query(
      `SELECT pt.id, pt.receipt_number, pt.payment_date, pt.amount::float AS amount, pt.payment_method::text AS method, pt.transaction_type, pr.full_name AS recorded_by
       FROM payment_transactions pt LEFT JOIN profiles pr ON pr.id=pt.collected_by WHERE pt.membership_id=$1 AND pt.status='completed' ORDER BY pt.payment_date DESC`, [ms.id]),
    query('SELECT name FROM libraries WHERE id=$1', [ms.library_id]),
  ]);
  sendSuccess(res, { ...rows[0], library: lib[0]?.name, total_fee: fees.total_fee, amount_paid: fees.amount_paid, remaining: fees.remaining, payment_status: fees.payment_status, payments });
}));

router.post('/memberships/:id/renew', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  if (['cancelled'].includes(ms.status)) throw new ConflictError('A cancelled membership cannot be renewed');
  const planId = req.body?.plan_id ?? ms.plan_id;
  const out = await withTransaction(async (db) => {
    const { rows: plan } = await db.query('SELECT id, duration_days FROM membership_plans WHERE id=$1 AND library_id=$2 AND is_active', [planId, ms.library_id]);
    if (!plan[0]) throw new NotFoundError('Membership plan');
    const today = istNow().date;
    const start = ms.end_date >= today ? addDays(ms.end_date, 1) : today;
    const price = await quotePrice(db, { seatId: ms.seat_id, shiftId: ms.shift_template_id, planId, date: start, renewal: true });
    const r = await allocateMembership(db, {
      orgId: ms.organization_id, libraryId: ms.library_id, branchId: ms.branch_id, profileId: ms.profile_id, memberId: ms.member_id,
      seatId: ms.seat_id, shiftId: ms.shift_template_id, planId, durationDays: plan[0].duration_days, price, startDate: start,
      previousMembershipId: ms.id, actorId: req.user!.id,
    });
    // A pending renewal request for this membership is fulfilled by this renewal.
    await db.query(`UPDATE booking_requests SET status='approved', decided_by=$2, decided_at=NOW(), approved_price=$3, approved_seat_id=seat_id, updated_at=NOW()
                    WHERE membership_id=$1 AND kind='renewal' AND status='pending'`, [ms.id, req.user!.id, price]);
    await logActivity(db, { action: 'membership.renew', resourceType: 'membership', resourceId: r.membership.id, libraryId: ms.library_id,
      oldValues: { membership_id: ms.id, end_date: ms.end_date }, newValues: { start_date: r.start_date, end_date: r.end_date, agreed_fee: price } }, req);
    return r;
  });
  sendSuccess(res, { membership_id: out.membership.id, membership_no: out.membership.membership_no, start_date: out.start_date, end_date: out.end_date, agreed_fee: Number(out.membership.agreed_fee), fee_record_id: out.fee_record.id }, 'Membership renewed', 201);
}));

router.post('/memberships/:id/extend', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  const days = Number(req.body?.days);
  if (!Number.isInteger(days) || days < 1 || days > 366) throw new AppError('Days must be between 1 and 366', 400, 'VALIDATION_ERROR');
  if (!['active', 'suspended'].includes(ms.status)) throw new ConflictError(`Only active memberships can be extended (this one is ${ms.status})`);
  const extraFee = req.body?.additional_fee !== undefined && req.body.additional_fee !== null && req.body.additional_fee !== '' ? positiveAmount(req.body.additional_fee, 'Additional fee') : null;
  const newEnd = addDays(ms.end_date, days);
  await withTransaction(async (db) => {
    if (ms.seat_id) {
      await lockSeatShift(db, ms.seat_id, ms.shift_template_id);
      await assertSeatFree(db, ms.seat_id, ms.shift_template_id, addDays(ms.end_date, 1), newEnd, ms.id);
    }
    await db.query(`UPDATE memberships SET end_date=$2, updated_at=NOW() WHERE id=$1`, [ms.id, newEnd]);
    await db.query(`UPDATE seat_allocations SET end_date=$2 WHERE membership_id=$1 AND is_active`, [ms.id, newEnd]);
    if (extraFee) {
      await db.query(`INSERT INTO fee_records (organization_id, library_id, membership_id, member_id, description, amount_due, due_date)
                      VALUES ($1,$2,$3,$4,$5,$6,CURRENT_DATE)`, [ms.organization_id, ms.library_id, ms.id, ms.member_id, `Extension · ${days} days`, extraFee]);
    }
    await notifyStudent(db, { orgId: ms.organization_id, profileId: ms.profile_id, memberId: ms.member_id, kind: 'membership_extended', type: 'membership_expiry',
      title: 'Membership extended', body: `Your membership now ends on ${newEnd}.`, data: { membership_id: ms.id } });
    await logActivity(db, { action: 'membership.extend', resourceType: 'membership', resourceId: ms.id, libraryId: ms.library_id,
      oldValues: { end_date: ms.end_date }, newValues: { end_date: newEnd, additional_fee: extraFee } }, req);
  });
  sendSuccess(res, { id: ms.id, end_date: newEnd }, 'Membership extended');
}));

router.post('/memberships/:id/suspend', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  if (ms.status !== 'active') throw new ConflictError(`Only active memberships can be suspended (this one is ${ms.status})`);
  const reason = optText(req.body?.reason, 500);
  await query(`UPDATE memberships SET status='suspended', notes=COALESCE($2, notes), updated_at=NOW() WHERE id=$1`, [ms.id, reason]);
  await notifyStudent(null, { orgId: ms.organization_id, profileId: ms.profile_id, memberId: ms.member_id, kind: 'membership_suspended', type: 'membership_expiry',
    title: 'Membership suspended', body: reason ? `Reason: ${reason}` : 'Please contact your librarian.', data: { membership_id: ms.id } });
  await logActivity(req, { action: 'membership.suspend', resourceType: 'membership', resourceId: ms.id, libraryId: ms.library_id, oldValues: { status: ms.status }, newValues: { status: 'suspended', reason } });
  sendSuccess(res, { id: ms.id, status: 'suspended' }, 'Membership suspended');
}));

router.post('/memberships/:id/resume', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  if (ms.status !== 'suspended') throw new ConflictError('Only suspended memberships can be resumed');
  await query(`UPDATE memberships SET status='active', updated_at=NOW() WHERE id=$1`, [ms.id]);
  await logActivity(req, { action: 'membership.resume', resourceType: 'membership', resourceId: ms.id, libraryId: ms.library_id, oldValues: { status: 'suspended' }, newValues: { status: 'active' } });
  sendSuccess(res, { id: ms.id, status: 'active' }, 'Membership resumed');
}));

router.post('/memberships/:id/cancel', wrap(async (req, res) => {
  const ms = await myMembership(req, req.params.id!);
  const reason = requireText(req.body?.reason, 'Reason', 3, 500);
  if (['cancelled', 'expired'].includes(ms.status)) throw new ConflictError(`Membership is already ${ms.status}`);
  await withTransaction(async (db) => {
    await db.query(`UPDATE memberships SET status='cancelled', cancel_reason=$2, actual_end_date=CURRENT_DATE, updated_at=NOW() WHERE id=$1`, [ms.id, reason]);
    await db.query(`UPDATE seat_allocations SET is_active=false, end_date=LEAST(end_date, CURRENT_DATE) WHERE membership_id=$1 AND is_active`, [ms.id]);
    await db.query(`UPDATE booking_requests SET status='cancelled', decision_reason='Membership cancelled', updated_at=NOW() WHERE membership_id=$1 AND status='pending'`, [ms.id]);
    await notifyStudent(db, { orgId: ms.organization_id, profileId: ms.profile_id, memberId: ms.member_id, kind: 'membership_cancelled', type: 'membership_expiry',
      title: 'Membership cancelled', body: `Reason: ${reason}`, data: { membership_id: ms.id } });
    await logActivity(db, { action: 'membership.cancel', resourceType: 'membership', resourceId: ms.id, libraryId: ms.library_id, oldValues: { status: ms.status }, newValues: { status: 'cancelled', reason } }, req);
  });
  sendSuccess(res, { id: ms.id, status: 'cancelled' }, 'Membership cancelled');
}));

export default router;
