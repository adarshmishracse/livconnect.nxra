import { Router, Request, Response, NextFunction } from 'express';
import { query, withTransaction } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { addDays, istNow } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { resolvePricesBatch } from '../../utils/pricing';
import { allocateMembership, assertSeatFree, libraryFor, lockSeatShift, myLibraryIds, myMember, quotePrice } from './core';
import { checkSeatShiftInLibrary } from './students';
import { MEMBERSHIP_DISPLAY_SQL, notifyStudent, orgSettings, requireText, money } from './shared';

const router = Router();
const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

const BOOKING_COLS = `
  b.id, b.request_no AS request_id, b.request_no, b.kind, b.status, b.profile_id, p.full_name AS student_name,
  COALESCE(p.student_code, mm.membership_number) AS student_id, p.phone AS student_mobile, p.email AS student_email, p.avatar_url AS student_photo,
  l.id AS library_id, l.name AS library, fl.id AS floor_id, fl.name AS floor, s.id AS seat_id, s.seat_number AS requested_seat,
  sh.id AS shift_id, sh.name AS shift, to_char(sh.start_time,'HH24:MI') AS shift_start, to_char(sh.end_time,'HH24:MI') AS shift_end,
  b.plan_id, mp.name AS plan, b.duration_days AS duration, b.price::float AS requested_fee, b.remarks,
  b.created_at AS request_date, b.decided_at, b.decision_reason, b.approved_price::float AS approved_price,
  aps.seat_number AS approved_seat, b.membership_id`;
const BOOKING_FROM = `
  FROM booking_requests b JOIN profiles p ON p.id=b.profile_id JOIN libraries l ON l.id=b.library_id
  LEFT JOIN members mm ON mm.profile_id=b.profile_id AND mm.library_id=b.library_id AND mm.deleted_at IS NULL
  LEFT JOIN floors fl ON fl.id=b.floor_id LEFT JOIN seats s ON s.id=b.seat_id LEFT JOIN seats aps ON aps.id=b.approved_seat_id
  LEFT JOIN shift_templates sh ON sh.id=b.shift_id LEFT JOIN membership_plans mp ON mp.id=b.plan_id`;

// ── L5 Booking requests ──────────────────────────────────────────────────
router.get('/bookings', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const params: any[] = [lib.id];
  let filter = '';
  if (req.query.status) { params.push(String(req.query.status)); filter += ` AND b.status=$${params.length}`; }
  if (req.query.kind) { params.push(String(req.query.kind)); filter += ` AND b.kind=$${params.length}`; }
  const { rows } = await query(`SELECT ${BOOKING_COLS} ${BOOKING_FROM} WHERE b.library_id=$1 ${filter} ORDER BY (b.status='pending') DESC, b.created_at DESC LIMIT 300`, params);
  const { rows: counts } = await query(`SELECT status, COUNT(*)::int AS n FROM booking_requests WHERE library_id=$1 GROUP BY status`, [lib.id]);
  sendSuccess(res, { items: rows, counts: Object.fromEntries(counts.map(c => [c.status, c.n])) });
}));

async function myBooking(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(`SELECT b.*, l.organization_id AS org_id FROM booking_requests b JOIN libraries l ON l.id=b.library_id
                                WHERE b.id=$1 AND b.library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Booking request');
  return rows[0];
}

async function branchOf(libraryId: string) {
  const { rows } = await query(`SELECT id FROM library_branches WHERE library_id=$1 ORDER BY is_main_branch DESC, created_at LIMIT 1`, [libraryId]);
  if (!rows[0]) throw new NotFoundError('Library branch');
  return rows[0].id as string;
}

/** Seats in the booking's shift that are free for the whole requested period. */
async function freeSeats(branchId: string, shiftId: string, from: string, to: string) {
  const { rows } = await query(
    `SELECT s.id, s.seat_number, s.category, fl.name AS floor, fl.id AS floor_id FROM seats s LEFT JOIN floors fl ON fl.id=s.floor_id
     WHERE s.branch_id=$1 AND s.is_active AND s.status::text NOT IN ('blocked','maintenance')
       AND NOT EXISTS (SELECT 1 FROM seat_allocations sa WHERE sa.seat_id=s.id AND sa.shift_template_id=$2 AND sa.is_active
                         AND sa.start_date <= $4 AND sa.end_date >= $3)
     ORDER BY fl.floor_number NULLS LAST, length(s.seat_number), s.seat_number`, [branchId, shiftId, from, to]);
  return rows;
}

router.get('/bookings/:id', wrap(async (req, res) => {
  const b = await myBooking(req, req.params.id!);
  const branchId = await branchOf(b.library_id);
  const { rows } = await query(`SELECT ${BOOKING_COLS} ${BOOKING_FROM} WHERE b.id=$1`, [b.id]);
  const today = istNow().date;
  let start = today;
  if (b.kind === 'renewal' && b.membership_id) {
    const { rows: prev } = await query('SELECT end_date FROM memberships WHERE id=$1', [b.membership_id]);
    if (prev[0] && prev[0].end_date >= today) start = addDays(prev[0].end_date, 1);
  }
  const end = addDays(start, b.duration_days - 1);
  const seats = await freeSeats(branchId, b.shift_id, start, end);
  const requestedFree = b.seat_id ? seats.some(s => s.id === b.seat_id) : false;
  let currentQuote: number | null = null;
  try {
    currentQuote = await withTransaction(db => quotePrice(db, { seatId: b.seat_id, shiftId: b.shift_id, planId: b.plan_id, date: start, renewal: b.kind === 'renewal' }));
  } catch { currentQuote = null; }
  const [{ rows: profile }, { rows: previous }] = await Promise.all([
    query(`SELECT id, full_name, student_code, phone, email, avatar_url, education, school_college, course, emergency_contact_name, emergency_contact_phone, created_at
           FROM profiles WHERE id=$1`, [b.profile_id]),
    query(
      `SELECT ms.id, ms.membership_no, ms.start_date, ms.end_date, ${MEMBERSHIP_DISPLAY_SQL('ms')} AS status, s.seat_number, sh.name AS shift, ms.agreed_fee::float AS agreed_fee
       FROM memberships ms JOIN members m ON m.id=ms.member_id LEFT JOIN seats s ON s.id=ms.seat_id LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id
       WHERE m.profile_id=$1 AND m.library_id=$2 ORDER BY ms.end_date DESC LIMIT 1`, [b.profile_id, b.library_id]),
  ]);
  sendSuccess(res, {
    ...rows[0],
    student_profile: profile[0],
    period: { start_date: start, end_date: end },
    applicable_pricing: { requested_price: Number(b.price), current_price: currentQuote },
    seat_availability: { requested_seat_available: requestedFree, available_seats: seats },
    previous_membership: previous[0] ?? null,
  });
}));

router.post('/bookings/:id/approve', wrap(async (req, res) => {
  const pre = await myBooking(req, req.params.id!);
  const branchId = await branchOf(pre.library_id);
  const settings = await orgSettings(pre.org_id);
  const result = await withTransaction(async (db) => {
    const { rows: locked } = await db.query(`SELECT * FROM booking_requests WHERE id=$1 FOR UPDATE`, [pre.id]);
    const b = locked[0];
    if (b.status !== 'pending') throw new ConflictError(`This request is already ${b.status}`);
    const seatId: string | null = req.body?.seat_id || b.seat_id;
    if (!seatId) throw new AppError('Choose a seat to assign', 400, 'VALIDATION_ERROR');
    await checkSeatShiftInLibrary(db, branchId, seatId, b.shift_id);

    let previous: any = null;
    const today = istNow().date;
    let start = today;
    if (b.kind === 'renewal') {
      const { rows: prev } = await db.query('SELECT * FROM memberships WHERE id=$1', [b.membership_id]);
      previous = prev[0];
      if (!previous) throw new NotFoundError('Membership to renew');
      if (previous.end_date >= today) start = addDays(previous.end_date, 1);
    }
    // Agreed price: the snapshot the student saw for their seat; a different seat is re-quoted from the owner's rules.
    let price = seatId === b.seat_id ? Number(b.price) : await quotePrice(db, { seatId, shiftId: b.shift_id, planId: b.plan_id, date: start, renewal: b.kind === 'renewal' });
    if (req.body?.price !== undefined && req.body.price !== null && Number(req.body.price) !== price) {
      const allowed = !!(settings.allow_price_adjustment ?? settings.rules?.allow_price_adjustment ?? settings.business?.allow_price_adjustment);
      if (!allowed) throw new AppError('Price adjustments are not allowed. The price comes from the owner\'s pricing.', 400, 'PRICE_LOCKED');
      const adjusted = Number(req.body.price);
      if (!Number.isFinite(adjusted) || adjusted <= 0) throw new AppError('Price must be greater than 0', 400, 'VALIDATION_ERROR');
      price = Math.round(adjusted * 100) / 100;
    }
    const alloc = await allocateMembership(db, {
      orgId: b.organization_id, libraryId: b.library_id, branchId, profileId: b.profile_id, memberId: previous?.member_id ?? null,
      seatId, shiftId: b.shift_id, planId: b.plan_id, durationDays: b.duration_days, price, startDate: start,
      bookingId: b.id, previousMembershipId: previous?.id ?? null, actorId: req.user!.id,
    });
    await db.query(
      `UPDATE booking_requests SET status='approved', decided_by=$2, decided_at=NOW(), approved_seat_id=$3, approved_price=$4,
         membership_id=COALESCE(membership_id, $5), member_id=$6, updated_at=NOW() WHERE id=$1`,
      [b.id, req.user!.id, seatId, price, alloc.membership.id, alloc.member.id]);
    await logActivity(db, {
      action: b.kind === 'renewal' ? 'booking.approve_renewal' : 'booking.approve', resourceType: 'booking_request', resourceId: b.id, libraryId: b.library_id,
      oldValues: { status: 'pending', seat_id: b.seat_id, price: Number(b.price) },
      newValues: { status: 'approved', seat_id: seatId, agreed_price: price, membership_id: alloc.membership.id },
    }, req);
    return { b, alloc, price, seatId };
  });
  sendSuccess(res, {
    id: result.b.id, request_no: result.b.request_no, status: 'approved',
    membership: {
      id: result.alloc.membership.id, membership_no: result.alloc.membership.membership_no, seat_number: result.alloc.seat_number,
      start_date: result.alloc.start_date, end_date: result.alloc.end_date, agreed_fee: result.price,
    },
    fee_record: { id: result.alloc.fee_record.id, amount_due: Number(result.alloc.fee_record.amount_due), outstanding: Number(result.alloc.fee_record.amount_due) },
  }, 'Booking approved');
}));

router.post('/bookings/:id/reject', wrap(async (req, res) => {
  const b = await myBooking(req, req.params.id!);
  const reason = requireText(req.body?.reason, 'Rejection reason', 3, 500);
  const { rows } = await query(
    `UPDATE booking_requests SET status='rejected', decision_reason=$2, decided_by=$3, decided_at=NOW(), updated_at=NOW()
     WHERE id=$1 AND status='pending' RETURNING id`, [b.id, reason, req.user!.id]);
  if (!rows[0]) throw new ConflictError(`This request is already ${b.status}`);
  await notifyStudent(null, { orgId: b.organization_id, profileId: b.profile_id, memberId: b.member_id, kind: 'booking_rejected', type: 'booking',
    title: b.kind === 'renewal' ? 'Renewal request rejected' : 'Booking request rejected', body: `Reason: ${reason}`, data: { booking_id: b.id } });
  await logActivity(req, { action: 'booking.reject', resourceType: 'booking_request', resourceId: b.id, libraryId: b.library_id, oldValues: { status: 'pending' }, newValues: { status: 'rejected', reason } });
  sendSuccess(res, { id: b.id, status: 'rejected' }, 'Booking rejected');
}));

// ── L6 Floors & seats ────────────────────────────────────────────────────
router.get('/floors', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const today = istNow().date;
  const { rows } = await query(
    `SELECT f.id, f.name, f.floor_number, f.description, f.max_capacity, f.status,
            COUNT(s.id) FILTER (WHERE s.is_active)::int AS total_seats,
            COUNT(s.id) FILTER (WHERE s.is_active AND EXISTS (SELECT 1 FROM seat_allocations sa WHERE sa.seat_id=s.id AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date))::int AS occupied_seats,
            COUNT(s.id) FILTER (WHERE s.is_active AND s.status::text IN ('blocked','maintenance'))::int AS unavailable_seats
     FROM floors f LEFT JOIN seats s ON s.floor_id=f.id WHERE f.library_id=$1 GROUP BY f.id ORDER BY f.floor_number`, [lib.id, today]);
  sendSuccess(res, rows.map(f => ({ ...f, available_seats: Math.max(0, f.total_seats - f.occupied_seats - f.unavailable_seats) })));
}));

/** Seat layout of a floor with per-shift status, assigned student and price. Shared with the student panel. */
export async function seatLayout(floorId: string, shiftId: string | null, planId: string | null, opts: { includeStudents: boolean; from?: string; to?: string }) {
  const today = istNow().date;
  const from = opts.from ?? today, to = opts.to ?? today;
  const { rows: seats } = await query(
    `SELECT s.id, s.seat_number, s.label, s.category, s.status::text AS base_status, s.is_active, fl.name AS floor, fl.id AS floor_id, s.branch_id
     FROM seats s JOIN floors fl ON fl.id=s.floor_id WHERE s.floor_id=$1 AND s.is_active
     ORDER BY length(s.seat_number), s.seat_number`, [floorId]);
  if (!seats.length) return [];
  const ids = seats.map(s => s.id);
  const [{ rows: allocs }, { rows: pending }, { rows: shifts }] = await Promise.all([
    query(
      `SELECT sa.seat_id, sa.shift_template_id, sh.name AS shift, sa.start_date, sa.end_date, m.full_name, m.id AS member_id,
              ms.id AS membership_id, ms.agreed_fee::float AS agreed_fee
       FROM seat_allocations sa JOIN members m ON m.id=sa.member_id JOIN memberships ms ON ms.id=sa.membership_id
       JOIN shift_templates sh ON sh.id=sa.shift_template_id
       WHERE sa.seat_id = ANY($1::uuid[]) AND sa.is_active AND sa.start_date <= $3 AND sa.end_date >= $2`, [ids, from, to]),
    query(`SELECT seat_id, shift_id FROM booking_requests WHERE seat_id = ANY($1::uuid[]) AND status='pending'`, [ids]),
    query(`SELECT id, name, to_char(start_time,'HH24:MI') AS start_time, to_char(end_time,'HH24:MI') AS end_time FROM shift_templates
           WHERE branch_id=$1 AND is_active AND booking_open ORDER BY start_time`, [seats[0].branch_id]),
  ]);
  let plan = planId;
  if (!plan) {
    const { rows } = await query(`SELECT mp.id FROM membership_plans mp JOIN libraries l ON l.id=mp.library_id JOIN library_branches b ON b.library_id=l.id
                                  WHERE b.id=$1 AND mp.is_active ORDER BY mp.duration_days LIMIT 1`, [seats[0].branch_id]);
    plan = rows[0]?.id ?? null;
  }
  const prices = new Map<string, number | null>();
  if (shiftId && plan) {
    const { rows: lib } = await query('SELECT library_id FROM library_branches WHERE id=$1', [seats[0].branch_id]);
    const batch = await resolvePricesBatch(null, { libraryId: lib[0].library_id, seats, shiftId, planId: plan, date: today });
    for (const s of seats) {
      const p = batch.get(s.id)?.price;
      prices.set(s.id, p && p > 0 ? p : null);
    }
  }
  return seats.map(s => {
    const mine = allocs.filter(a => a.seat_id === s.id);
    const inShift = shiftId ? mine.find(a => a.shift_template_id === shiftId) : null;
    const reserved = pending.some(p => p.seat_id === s.id && (!shiftId || p.shift_id === shiftId)) || s.base_status === 'reserved';
    let status: string;
    if (['blocked', 'maintenance'].includes(s.base_status)) status = s.base_status;
    else if (shiftId ? inShift : mine.length >= shifts.length && shifts.length > 0) status = 'occupied';
    else if (reserved) status = 'reserved';
    else status = 'available';
    const takenShiftIds = new Set(mine.map(a => a.shift_template_id));
    return {
      id: s.id, seat_number: s.seat_number, label: s.label, category: s.category, floor: s.floor, floor_id: s.floor_id, status,
      available_shifts: shifts.filter(sh => !takenShiftIds.has(sh.id)).map(sh => ({ id: sh.id, name: sh.name, start_time: sh.start_time, end_time: sh.end_time })),
      price: prices.get(s.id) ?? null,
      ...(opts.includeStudents ? {
        assigned_student: inShift ? { member_id: inShift.member_id, name: inShift.full_name, membership_id: inShift.membership_id } : null,
        allocations: mine.map(a => ({ shift: a.shift, member_id: a.member_id, name: a.full_name, start_date: a.start_date, end_date: a.end_date })),
      } : {}),
    };
  });
}

async function myFloor(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(`SELECT * FROM floors WHERE id=$1 AND library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Floor');
  return rows[0];
}

router.get('/floors/:id/seats', wrap(async (req, res) => {
  const floor = await myFloor(req, req.params.id!);
  const shiftId = (req.query.shift_id as string) || null;
  if (shiftId) {
    const { rows } = await query(`SELECT 1 FROM shift_templates st JOIN library_branches b ON b.id=st.branch_id WHERE st.id=$1 AND b.library_id=$2`, [shiftId, floor.library_id]);
    if (!rows[0]) throw new NotFoundError('Shift');
  }
  const seats = await seatLayout(floor.id, shiftId, (req.query.plan_id as string) || null, { includeStudents: true });
  const counts = seats.reduce((acc: Record<string, number>, s) => { acc[s.status] = (acc[s.status] ?? 0) + 1; return acc; }, {});
  sendSuccess(res, { floor: { id: floor.id, name: floor.name, floor_number: floor.floor_number }, shift_id: shiftId, counts, seats });
}));

async function mySeat(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT s.*, s.status::text AS status_text, b.library_id, l.organization_id AS org_id, fl.name AS floor_name
     FROM seats s JOIN library_branches b ON b.id=s.branch_id JOIN libraries l ON l.id=b.library_id LEFT JOIN floors fl ON fl.id=s.floor_id
     WHERE s.id=$1 AND b.library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Seat');
  return rows[0];
}

router.get('/seats/:id', wrap(async (req, res) => {
  const seat = await mySeat(req, req.params.id!);
  const today = istNow().date;
  const { rows: history } = await query(
    `SELECT sa.id, sa.start_date, sa.end_date, sa.is_active, sh.name AS shift, sh.id AS shift_id, m.full_name AS student, m.id AS member_id,
            ms.id AS membership_id, ms.membership_no, ms.agreed_fee::float AS agreed_price, ms.end_date AS membership_expiry,
            ${MEMBERSHIP_DISPLAY_SQL('ms')} AS membership_status
     FROM seat_allocations sa JOIN members m ON m.id=sa.member_id JOIN memberships ms ON ms.id=sa.membership_id
     JOIN shift_templates sh ON sh.id=sa.shift_template_id WHERE sa.seat_id=$1 ORDER BY sa.start_date DESC LIMIT 100`, [seat.id]);
  const current = history.filter(h => h.is_active && h.start_date <= today && h.end_date >= today);
  sendSuccess(res, {
    id: seat.id, seat_number: seat.seat_number, floor: seat.floor_name, category: seat.category, status: seat.status_text,
    current_allocations: current.map(h => ({
      membership_id: h.membership_id, member_id: h.member_id, assigned_student: h.student, shift: h.shift, shift_id: h.shift_id,
      allocation_start: h.start_date, membership_expiry: h.membership_expiry, agreed_price: h.agreed_price,
    })),
    allocation_history: history,
  });
}));

router.post('/seats/:id/assign', wrap(async (req, res) => {
  const seat = await mySeat(req, req.params.id!);
  const { member_id, shift_id, plan_id } = req.body ?? {};
  if (!member_id || !shift_id || !plan_id) throw new AppError('Choose student, shift and plan', 400, 'VALIDATION_ERROR');
  const member = await myMember(req, member_id);
  if (member.library_id !== seat.library_id) throw new NotFoundError('Student');
  if (member.status === 'suspended') throw new ConflictError('This student is suspended');
  const out = await withTransaction(async (db) => {
    const { rows: plan } = await db.query('SELECT id, duration_days FROM membership_plans WHERE id=$1 AND library_id=$2 AND is_active', [plan_id, seat.library_id]);
    if (!plan[0]) throw new NotFoundError('Membership plan');
    await checkSeatShiftInLibrary(db, seat.branch_id, seat.id, shift_id);
    const price = await quotePrice(db, { seatId: seat.id, shiftId: shift_id, planId: plan_id, date: istNow().date });
    const r = await allocateMembership(db, {
      orgId: seat.org_id, libraryId: seat.library_id, branchId: seat.branch_id, profileId: member.profile_id, memberId: member.id,
      seatId: seat.id, shiftId: shift_id, planId: plan_id, durationDays: plan[0].duration_days, price, actorId: req.user!.id,
    });
    await logActivity(db, { action: 'seat.assign', resourceType: 'seat', resourceId: seat.id, libraryId: seat.library_id,
      newValues: { member_id: member.id, shift_id, plan_id, agreed_fee: price, membership_id: r.membership.id } }, req);
    return r;
  });
  sendSuccess(res, { membership_id: out.membership.id, membership_no: out.membership.membership_no, seat_number: out.seat_number, start_date: out.start_date, end_date: out.end_date, agreed_fee: Number(out.membership.agreed_fee) }, 'Seat assigned', 201);
}));

router.post('/seats/:id/release', wrap(async (req, res) => {
  const seat = await mySeat(req, req.params.id!);
  const membershipId = req.body?.membership_id;
  if (!membershipId) throw new AppError('membership_id is required', 400, 'VALIDATION_ERROR');
  const { rows } = await query(
    `UPDATE seat_allocations SET is_active=false, end_date=LEAST(end_date, CURRENT_DATE) WHERE seat_id=$1 AND membership_id=$2 AND is_active RETURNING id`,
    [seat.id, membershipId]);
  if (!rows[0]) throw new NotFoundError('Active allocation for this seat');
  await query(`UPDATE memberships SET seat_id=NULL, updated_at=NOW() WHERE id=$1 AND seat_id=$2`, [membershipId, seat.id]);
  await logActivity(req, { action: 'seat.release', resourceType: 'seat', resourceId: seat.id, libraryId: seat.library_id, oldValues: { membership_id: membershipId } });
  sendSuccess(res, { seat_id: seat.id, membership_id: membershipId }, 'Seat released');
}));

const SEAT_STATUSES = ['available', 'reserved', 'blocked', 'maintenance'];
router.patch('/seats/:id', wrap(async (req, res) => {
  const seat = await mySeat(req, req.params.id!);
  const status = req.body?.status;
  if (!SEAT_STATUSES.includes(status)) throw new AppError(`status must be one of: ${SEAT_STATUSES.join(', ')}`, 400, 'VALIDATION_ERROR');
  await query(`UPDATE seats SET status=$2::seat_status, updated_at=NOW() WHERE id=$1`, [seat.id, status]);
  await logActivity(req, { action: 'seat.status', resourceType: 'seat', resourceId: seat.id, libraryId: seat.library_id, oldValues: { status: seat.status_text }, newValues: { status } });
  sendSuccess(res, { id: seat.id, status });
}));

/** Change seat and/or shift of an active membership (L4/L6 "change seat", "change shift"). */
router.post('/memberships/:id/change-seat', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT ms.*, m.library_id, m.profile_id FROM memberships ms JOIN members m ON m.id=ms.member_id WHERE ms.id=$1 AND m.library_id = ANY($2::uuid[])`,
    [req.params.id, ids]);
  const ms = rows[0];
  if (!ms) throw new NotFoundError('Membership');
  if (!['active', 'suspended'].includes(ms.status)) throw new ConflictError(`Only active memberships can change seat (this one is ${ms.status})`);
  const seatId = req.body?.seat_id || ms.seat_id;
  const shiftId = req.body?.shift_id || ms.shift_template_id;
  if (!seatId) throw new AppError('Choose a seat', 400, 'VALIDATION_ERROR');
  if (seatId === ms.seat_id && shiftId === ms.shift_template_id) throw new AppError('Nothing to change', 400, 'VALIDATION_ERROR');
  const today = istNow().date;
  const from = ms.start_date > today ? ms.start_date : today;
  const out = await withTransaction(async (db) => {
    await checkSeatShiftInLibrary(db, ms.branch_id, seatId, shiftId);
    await lockSeatShift(db, seatId, shiftId);
    const seat = await assertSeatFree(db, seatId, shiftId, from, ms.end_date, ms.id);
    await db.query(`UPDATE seat_allocations SET is_active=false, end_date=LEAST(end_date, $2::date - 1) WHERE membership_id=$1 AND is_active`, [ms.id, from]);
    await db.query(
      `INSERT INTO seat_allocations (membership_id, seat_id, shift_template_id, member_id, organization_id, branch_id, start_date, end_date, allocated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [ms.id, seatId, shiftId, ms.member_id, ms.organization_id, ms.branch_id, from, ms.end_date, req.user!.id]);
    await db.query(`UPDATE memberships SET seat_id=$2, shift_template_id=$3, updated_at=NOW() WHERE id=$1`, [ms.id, seatId, shiftId]);
    await notifyStudent(db, { orgId: ms.organization_id, profileId: ms.profile_id, memberId: ms.member_id, kind: 'seat_changed', type: 'shift_change',
      title: 'Seat / shift updated', body: `From ${from} your seat is ${seat.seat_number}.`, data: { membership_id: ms.id } });
    await logActivity(db, { action: 'membership.change_seat', resourceType: 'membership', resourceId: ms.id, libraryId: ms.library_id,
      oldValues: { seat_id: ms.seat_id, shift_id: ms.shift_template_id }, newValues: { seat_id: seatId, shift_id: shiftId, from } }, req);
    return seat;
  });
  sendSuccess(res, { membership_id: ms.id, seat_number: out.seat_number, shift_id: shiftId, effective_from: from, agreed_fee: money(ms.agreed_fee) }, 'Seat updated');
}));

export default router;
