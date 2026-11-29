import { Router, Request, Response, NextFunction } from 'express';
import { query, withTransaction } from '../../db/pool';
import { authenticate, requireRole } from '../../middleware/auth.middleware';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { distanceMeters } from '../../utils/access';
import { addDays, istNow, toMinutes, weekdayOf } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { quotePrice } from '../librarian/core';
import { seatLayout } from '../librarian/bookings';
import { complaintResponses } from '../librarian/daily';
import {
  COMPLAINT_CATEGORIES, FEE_PAID_SQL, MEMBERSHIP_DISPLAY_SQL, deliverDueAnnouncements, displayStatus, feeTotals, money,
  notifyLibrarians, optText, orgSettings, paymentStatus, requireText, isoDate,
} from '../librarian/shared';

const router = Router();
router.use(authenticate, requireRole('member'));

const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
const me = (req: Request) => req.user!.id;

/** The student's memberships across libraries, newest first, with display status and fee totals. */
const MY_MEMBERSHIPS_SQL = `
  SELECT ms.id, ms.membership_no, ms.start_date, ms.end_date, ms.status::text AS raw_status, ${MEMBERSHIP_DISPLAY_SQL('ms')} AS status,
         GREATEST(ms.end_date - (NOW() AT TIME ZONE 'Asia/Kolkata')::date, 0) AS remaining_days, ms.agreed_fee::float AS agreed_fee,
         ms.seat_id, ms.shift_template_id AS shift_id, ms.plan_id, ms.member_id, ms.branch_id,
         l.id AS library_id, l.name AS library_name, l.organization_id, fl.name AS floor, s.seat_number,
         sh.name AS shift, to_char(sh.start_time,'HH24:MI') AS shift_start, to_char(sh.end_time,'HH24:MI') AS shift_end,
         mp.name AS plan, mp.duration_days,
         (SELECT COALESCE(SUM(fr.amount_due),0) FROM fee_records fr WHERE fr.membership_id=ms.id)::float AS total_fee,
         (SELECT COALESCE(SUM(${FEE_PAID_SQL}),0) FROM fee_records fr WHERE fr.membership_id=ms.id)::float AS amount_paid
  FROM memberships ms JOIN members m ON m.id=ms.member_id JOIN libraries l ON l.id=m.library_id
  LEFT JOIN seats s ON s.id=ms.seat_id LEFT JOIN floors fl ON fl.id=s.floor_id
  LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id LEFT JOIN membership_plans mp ON mp.id=ms.plan_id
  WHERE m.profile_id=$1 AND m.deleted_at IS NULL`;

function shapeMembership(r: any) {
  const total = money(r.total_fee), paid = money(r.amount_paid);
  return {
    id: r.id, membership_id: r.membership_no, membership_no: r.membership_no, library_id: r.library_id, library: r.library_name,
    floor: r.floor, seat: r.seat_number, seat_number: r.seat_number, seat_id: r.seat_id ?? null, shift: r.shift, shift_id: r.shift_id, shift_start: r.shift_start, shift_end: r.shift_end,
    plan: r.plan, plan_id: r.plan_id, duration_days: r.duration_days, start_date: r.start_date, expiry_date: r.end_date,
    remaining_days: Number(r.remaining_days ?? 0), status: r.status, agreed_fee: r.agreed_fee,
    total_fee: total, amount_paid: paid, remaining: money(Math.max(0, total - paid)), payment_status: paymentStatus(total, paid),
  };
}

async function myMemberships(profileId: string) {
  const { rows } = await query(`${MY_MEMBERSHIPS_SQL} ORDER BY (ms.status::text IN ('active','pending','suspended')) DESC, ms.end_date DESC`, [profileId]);
  return rows;
}

/** Membership that counts "today": active and in its date range; else the most relevant one. */
function currentOf(rows: any[]) {
  const today = istNow().date;
  return rows.find(r => r.raw_status === 'active' && r.start_date <= today && r.end_date >= today)
    ?? rows.find(r => ['active', 'pending', 'suspended'].includes(r.raw_status)) ?? rows[0] ?? null;
}

async function deliverForMe(rows: any[]) {
  const orgs = [...new Set(rows.map(r => r.organization_id).filter(Boolean))];
  for (const o of orgs) await deliverDueAnnouncements(o);
}

// ── S2 Dashboard ─────────────────────────────────────────────────────────
router.get('/dashboard', wrap(async (req, res) => {
  const memberships = await myMemberships(me(req));
  await deliverForMe(memberships);
  const cur = currentOf(memberships);
  const today = istNow().date;
  const [{ rows: p }, { rows: att }, { rows: todos }, { rows: upcoming }, { rows: notes }, { rows: pending }] = await Promise.all([
    query('SELECT full_name, avatar_url, student_code FROM profiles WHERE id=$1', [me(req)]),
    cur ? query(
      `SELECT check_in_time, status::text AS status, verification, failure_reason FROM attendance_records
       WHERE member_id=$1 AND attendance_date=$2 ORDER BY (verification IS DISTINCT FROM 'gps_failed') DESC, created_at DESC LIMIT 1`,
      [cur.member_id, today]) : Promise.resolve({ rows: [] as any[] }),
    query(
      `SELECT COUNT(*) FILTER (WHERE NOT is_done AND (due_date IS NULL OR due_date <= $2))::int AS today_pending,
              COUNT(*) FILTER (WHERE is_done)::int AS completed
       FROM study_tasks WHERE profile_id=$1`, [me(req), today]),
    query(`SELECT id, title, subject, due_date, priority FROM study_tasks WHERE profile_id=$1 AND NOT is_done AND due_date >= $2 ORDER BY due_date LIMIT 5`, [me(req), today]),
    query(`SELECT id, title, body, created_at, is_read, data->>'kind' AS kind FROM notifications WHERE recipient_id=$1 ORDER BY created_at DESC LIMIT 5`, [me(req)]),
    query(`SELECT COUNT(*)::int AS n FROM booking_requests WHERE profile_id=$1 AND status='pending'`, [me(req)]),
  ]);
  const m = cur ? shapeMembership(cur) : null;
  const a = att[0];
  sendSuccess(res, {
    profile: { name: p[0]?.full_name, photo: p[0]?.avatar_url, student_code: p[0]?.student_code, student_id: p[0]?.student_code },
    membership: m && {
      library: m.library, library_id: m.library_id, floor: m.floor, seat: m.seat, shift: m.shift, shift_start: m.shift_start, shift_end: m.shift_end,
      status: m.status, expiry_date: m.expiry_date, payment_status: m.payment_status, remaining_fees: m.remaining, membership_id: m.id,
    },
    pending_bookings: pending[0].n,
    today_attendance: {
      status: a && a.verification !== 'gps_failed' ? 'checked_in' : a ? 'failed' : 'not_checked_in',
      check_in_time: a && a.verification !== 'gps_failed' ? a.check_in_time : null,
      verification: a?.verification ?? null, failure_reason: a?.verification === 'gps_failed' ? a.failure_reason : null,
    },
    todos: { today_pending: todos[0].today_pending, completed: todos[0].completed, upcoming },
    notifications: notes,
  });
}));

// ── S3 Explore libraries ─────────────────────────────────────────────────
async function libraryCards(filter: { id?: string; search?: string; city?: string; facility?: string }) {
  const params: any[] = [istNow().date];
  const where = [`l.status = 'active'`, `COALESCE(l.is_public, true)`];
  if (filter.id) { params.push(filter.id); where.push(`l.id = $${params.length}`); }
  if (filter.search) { params.push(filter.search); where.push(`(l.name ILIKE '%' || $${params.length} || '%' OR l.city ILIKE '%' || $${params.length} || '%' OR l.address ILIKE '%' || $${params.length} || '%')`); }
  if (filter.city) { params.push(filter.city); where.push(`l.city ILIKE '%' || $${params.length} || '%'`); }
  if (filter.facility) { params.push(filter.facility); where.push(`EXISTS (SELECT 1 FROM unnest(COALESCE(l.facilities,'{}')) f WHERE f ILIKE $${params.length})`); }
  const { rows } = await query(
    `SELECT l.id, l.name, l.logo_url, l.photos, l.photo_url, l.address, l.city, l.state, l.latitude::float AS latitude, l.longitude::float AS longitude,
            to_char(l.opens_at,'HH24:MI') AS opens_at, to_char(l.closes_at,'HH24:MI') AS closes_at, COALESCE(l.facilities,'{}') AS facilities,
            l.working_days, l.organization_id, b.id AS branch_id,
            (SELECT COUNT(*) FROM seats s WHERE s.branch_id=b.id AND s.is_active AND s.status::text NOT IN ('blocked','maintenance'))::int AS bookable_seats,
            (SELECT COALESCE(json_agg(json_build_object('id', st.id, 'name', st.name, 'start_time', to_char(st.start_time,'HH24:MI'),
                       'end_time', to_char(st.end_time,'HH24:MI'), 'capacity', st.capacity,
                       'taken', (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa WHERE sa.shift_template_id=st.id AND sa.is_active
                                   AND $1::date BETWEEN sa.start_date AND sa.end_date)) ORDER BY st.start_time), '[]')
             FROM shift_templates st WHERE st.branch_id=b.id AND st.is_active AND st.booking_open) AS shifts,
            (SELECT MIN(pr.price * (1 - pr.discount_pct/100)) FROM pricing_rules pr WHERE pr.library_id=l.id AND pr.status='active'
               AND NOT pr.is_renewal AND pr.effective_from <= $1::date AND (pr.effective_to IS NULL OR pr.effective_to >= $1::date))::float AS min_rule_price,
            (SELECT MIN(mp.base_fee) FROM membership_plans mp WHERE mp.library_id=l.id AND mp.is_active AND mp.base_fee > 0)::float AS min_plan_price
     FROM libraries l JOIN LATERAL (SELECT id FROM library_branches WHERE library_id=l.id ORDER BY is_main_branch DESC, created_at LIMIT 1) b ON true
     WHERE ${where.join(' AND ')} ORDER BY l.name`, params);
  return rows.map(r => {
    const shifts = (r.shifts as any[]).map(s => {
      const cap = s.capacity > 0 ? Math.min(s.capacity, r.bookable_seats) : r.bookable_seats;
      return { id: s.id, name: s.name, start_time: s.start_time, end_time: s.end_time, available_seats: Math.max(0, cap - s.taken) };
    });
    return {
      id: r.id, name: r.name, logo_url: r.logo_url, image: r.photos?.[0] ?? r.photo_url ?? r.logo_url ?? null, photos: r.photos ?? [],
      location: [r.city, r.state].filter(Boolean).join(', '), address: r.address, city: r.city,
      latitude: r.latitude, longitude: r.longitude, opens_at: r.opens_at, closes_at: r.closes_at, working_days: r.working_days,
      facilities: r.facilities, organization_id: r.organization_id, branch_id: r.branch_id,
      available_seats: shifts.reduce((mx, s) => Math.max(mx, s.available_seats), 0), shifts,
      starting_price: r.min_rule_price ?? r.min_plan_price ?? null,
    };
  });
}

router.get('/libraries', wrap(async (req, res) => {
  const q = req.query as Record<string, string | undefined>;
  let cards = await libraryCards({ search: q.search?.trim(), city: q.city?.trim(), facility: q.facility?.trim() });
  if (q.shift) cards = cards.filter(c => c.shifts.some(s => s.name.toLowerCase().includes(q.shift!.toLowerCase()) || s.id === q.shift));
  if (q.has_seats === 'true') cards = cards.filter(c => c.available_seats > 0);
  if (q.min_price) cards = cards.filter(c => c.starting_price !== null && c.starting_price >= Number(q.min_price));
  if (q.max_price) cards = cards.filter(c => c.starting_price !== null && c.starting_price <= Number(q.max_price));
  const lat = Number(q.lat), lng = Number(q.lng);
  const withDist = cards.map(({ organization_id, branch_id, ...c }) => ({
    ...c,
    distance_km: Number.isFinite(lat) && Number.isFinite(lng) && q.lat && q.lng && c.latitude != null && c.longitude != null
      ? Math.round(distanceMeters(lat, lng, c.latitude, c.longitude) / 100) / 10 : null,
  }));
  if (withDist.some(c => c.distance_km !== null)) withDist.sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9));
  sendSuccess(res, withDist);
}));

// ── S4 Library details ───────────────────────────────────────────────────
router.get('/libraries/:id', wrap(async (req, res) => {
  const [card] = await libraryCards({ id: req.params.id });
  if (!card) throw new NotFoundError('Library');
  const today = istNow().date;
  const [{ rows: l }, { rows: holidays }, { rows: floors }, { rows: plans }, settings, { rows: occ }] = await Promise.all([
    query(`SELECT description, contact_phone, contact_email, policies AS rules, attendance_radius_m FROM libraries WHERE id=$1`, [card.id]),
    query(`SELECT name, holiday_date, is_recurring FROM library_holidays WHERE library_id=$1 AND (holiday_date >= $2 OR is_recurring) ORDER BY holiday_date LIMIT 20`, [card.id, today]),
    query(
      `SELECT f.id, f.name, f.floor_number, COUNT(s.id) FILTER (WHERE s.is_active AND s.status::text NOT IN ('blocked','maintenance'))::int AS seats
       FROM floors f LEFT JOIN seats s ON s.floor_id=f.id WHERE f.library_id=$1 AND f.status='active' GROUP BY f.id ORDER BY f.floor_number`, [card.id]),
    query(`SELECT id, name, duration_days, base_fee::float AS base_fee FROM membership_plans WHERE library_id=$1 AND is_active ORDER BY duration_days`, [card.id]),
    orgSettings(card.organization_id),
    query(
      `SELECT (SELECT COUNT(*) FROM seats s WHERE s.branch_id=$1 AND s.is_active)::int AS total,
              (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa WHERE sa.branch_id=$1 AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS occupied`,
      [card.branch_id, today]),
  ]);
  // Library-wide price per shift × plan (seat-specific rules can make individual seats cost more or less).
  const pricing: any[] = [];
  await withTransaction(async (db) => {
    for (const sh of card.shifts) {
      const row: any = { shift_id: sh.id, shift: sh.name, start_time: sh.start_time, end_time: sh.end_time, prices: [] };
      for (const plan of plans) {
        let price: number | null = null;
        try { price = await quotePrice(db, { seatId: null, shiftId: sh.id, planId: plan.id, date: today }); } catch { price = null; }
        row.prices.push({ plan_id: plan.id, plan: plan.name, duration_days: plan.duration_days, price });
      }
      pricing.push(row);
    }
  });
  const { organization_id, branch_id, ...pub } = card;
  sendSuccess(res, {
    ...pub,
    description: l[0]?.description ?? null, contact_number: l[0]?.contact_phone ?? null, contact_email: l[0]?.contact_email ?? null,
    rules: l[0]?.rules ?? null, holidays, map: { latitude: card.latitude, longitude: card.longitude },
    availability: { total_seats: occ[0].total, occupied_seats: occ[0].occupied, available_seats: card.available_seats, floors, shifts: card.shifts },
    plans, pricing,
    membership_rules: {
      durations: plans.map(p => ({ plan: p.name, days: p.duration_days })),
      membership: settings.rules.membership, renewal: settings.rules.renewal, cancellation: settings.rules.cancellation,
      seat_booking: settings.rules.seat_booking ?? 'Pick a free seat and shift; the librarian confirms your booking. Pay the fee at the library.',
      attendance: `Check in from inside the library (within ${l[0]?.attendance_radius_m ?? settings.attendance.default_radius_m} m) during your shift.`,
    },
  });
}));

// ── S5 Seat & shift selection ────────────────────────────────────────────
router.get('/libraries/:id/floors', wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT f.id, f.name, f.floor_number, f.description FROM floors f JOIN libraries l ON l.id=f.library_id
     WHERE f.library_id=$1 AND f.status='active' AND l.status='active' ORDER BY f.floor_number`, [req.params.id]);
  sendSuccess(res, rows);
}));

router.get('/floors/:id/seats', wrap(async (req, res) => {
  const { rows: f } = await query(`SELECT f.id, f.library_id FROM floors f JOIN libraries l ON l.id=f.library_id WHERE f.id=$1 AND f.status='active' AND l.status='active'`, [req.params.id]);
  if (!f[0]) throw new NotFoundError('Floor');
  const shiftId = (req.query.shift_id as string) || null;
  const planId = (req.query.plan_id as string) || null;
  let to = istNow().date;
  if (planId) {
    const { rows: plan } = await query('SELECT duration_days FROM membership_plans WHERE id=$1 AND library_id=$2', [planId, f[0].library_id]);
    if (!plan[0]) throw new NotFoundError('Membership plan');
    to = addDays(istNow().date, plan[0].duration_days - 1);
  }
  const seats = await seatLayout(f[0].id, shiftId, planId, { includeStudents: false, to });
  sendSuccess(res, seats);
}));

async function bookingContext(b: { seat_id: string; shift_id: string; plan_id: string; library_id?: string }) {
  const { rows } = await query(
    `SELECT s.id AS seat_id, s.seat_number, s.status::text AS seat_status, s.is_active, s.floor_id, fl.name AS floor,
            br.library_id, l.name AS library, l.organization_id, l.status::text AS library_status,
            st.id AS shift_id, st.name AS shift, to_char(st.start_time,'HH24:MI') AS shift_start, to_char(st.end_time,'HH24:MI') AS shift_end,
            st.is_active AS shift_active, st.booking_open, st.branch_id AS shift_branch, s.branch_id,
            mp.id AS plan_id, mp.name AS plan, mp.duration_days, mp.is_active AS plan_active, mp.library_id AS plan_library
     FROM seats s JOIN library_branches br ON br.id=s.branch_id JOIN libraries l ON l.id=br.library_id LEFT JOIN floors fl ON fl.id=s.floor_id
     JOIN shift_templates st ON st.id=$2 JOIN membership_plans mp ON mp.id=$3 WHERE s.id=$1`,
    [b.seat_id, b.shift_id, b.plan_id]);
  const c = rows[0];
  if (!c || !c.is_active || (b.library_id && c.library_id !== b.library_id)) throw new NotFoundError('Seat');
  if (c.library_status !== 'active') throw new ConflictError('This library is not accepting bookings');
  if (c.shift_branch !== c.branch_id || !c.shift_active) throw new NotFoundError('Shift');
  if (!c.booking_open) throw new ConflictError(`${c.shift} is not open for booking`);
  if (c.plan_library !== c.library_id || !c.plan_active) throw new NotFoundError('Membership plan');
  return c;
}

router.get('/quote', wrap(async (req, res) => {
  const q = req.query as Record<string, string>;
  if (!q.seat_id || !q.shift_id || !q.plan_id) throw new AppError('seat_id, shift_id and plan_id are required', 400, 'VALIDATION_ERROR');
  const c = await bookingContext(q as any);
  const renewal = q.renewal === 'true';
  const total = await withTransaction(db => quotePrice(db, { seatId: c.seat_id, shiftId: c.shift_id, planId: c.plan_id, date: istNow().date, renewal }));
  sendSuccess(res, {
    library: c.library, library_id: c.library_id, floor: c.floor, seat: c.seat_number, shift: c.shift, shift_start: c.shift_start, shift_end: c.shift_end,
    plan: c.plan, duration_days: c.duration_days, total_fee: total, renewal,
  });
}));

router.post('/bookings', wrap(async (req, res) => {
  const b = req.body ?? {};
  if (!b.seat_id || !b.shift_id || !b.plan_id) throw new AppError('Choose a seat, shift and membership duration', 400, 'VALIDATION_ERROR');
  const remarks = optText(b.remarks, 1000);
  const out = await withTransaction(async (db) => {
    const c = await bookingContext(b);
    if (b.floor_id && b.floor_id !== c.floor_id) throw new NotFoundError('Seat on this floor');
    const today = istNow().date;
    const end = addDays(today, c.duration_days - 1);
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`, [c.seat_id, c.shift_id]);
    if (['blocked', 'maintenance'].includes(c.seat_status)) throw new ConflictError(`Seat ${c.seat_number} is not available`);
    const { rows: clash } = await db.query(
      `SELECT 1 FROM seat_allocations WHERE seat_id=$1 AND shift_template_id=$2 AND is_active AND start_date <= $4 AND end_date >= $3 LIMIT 1`,
      [c.seat_id, c.shift_id, today, end]);
    if (clash[0]) throw new ConflictError(`Seat ${c.seat_number} is already taken in ${c.shift}. Pick another seat.`);
    const { rows: held } = await db.query(
      `SELECT profile_id FROM booking_requests WHERE seat_id=$1 AND shift_id=$2 AND status='pending' LIMIT 1`, [c.seat_id, c.shift_id]);
    if (held[0] && held[0].profile_id !== me(req)) throw new ConflictError(`Seat ${c.seat_number} is reserved by another request. Pick another seat.`);
    const { rows: mine } = await db.query(
      `SELECT request_no FROM booking_requests WHERE profile_id=$1 AND library_id=$2 AND status='pending' AND kind='new'`, [me(req), c.library_id]);
    if (mine[0]) throw new ConflictError(`You already have a pending request (${mine[0].request_no}) at this library`);
    const price = await quotePrice(db, { seatId: c.seat_id, shiftId: c.shift_id, planId: c.plan_id, date: today });
    const { rows: member } = await db.query(`SELECT id FROM members WHERE profile_id=$1 AND library_id=$2 AND deleted_at IS NULL LIMIT 1`, [me(req), c.library_id]);
    const { rows } = await db.query(
      `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, kind, profile_id, member_id, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'new',$9,$10,$11) RETURNING id, request_no, status, created_at`,
      [c.organization_id, c.library_id, c.floor_id, c.seat_id, c.shift_id, c.plan_id, c.duration_days, price, me(req), member[0]?.id ?? null, remarks]);
    const { rows: p } = await db.query('SELECT full_name FROM profiles WHERE id=$1', [me(req)]);
    await notifyLibrarians(db, c.organization_id, c.library_id, 'New booking request',
      `${p[0]?.full_name} requested seat ${c.seat_number} (${c.shift}, ${c.plan}) — ${rows[0].request_no}`, { kind: 'booking_request', booking_id: rows[0].id });
    await logActivity(db, { action: 'booking.request', resourceType: 'booking_request', resourceId: rows[0].id, libraryId: c.library_id,
      organizationId: c.organization_id, newValues: { seat: c.seat_number, shift: c.shift, plan: c.plan, price } }, req);
    return { ...rows[0], c, price };
  });
  sendSuccess(res, {
    id: out.id, request_id: out.request_no, request_no: out.request_no, status: out.status, created_at: out.created_at,
    summary: { library: out.c.library, floor: out.c.floor, seat: out.c.seat_number, shift: out.c.shift, duration_days: out.c.duration_days, plan: out.c.plan, total_fee: out.price },
  }, 'Booking request sent', 201);
}));

// ── S6 My booking requests ───────────────────────────────────────────────
const MY_BOOKING_SQL = `
  SELECT b.id, b.request_no AS request_id, b.request_no, b.kind, b.status, l.id AS library_id, l.name AS library, fl.name AS floor,
         s.seat_number AS seat, sh.name AS shift, to_char(sh.start_time,'HH24:MI') AS shift_start, to_char(sh.end_time,'HH24:MI') AS shift_end,
         mp.name AS plan, b.duration_days AS duration, b.price::float AS requested_price, b.remarks, b.created_at AS request_date,
         b.decided_at, b.decision_reason AS librarian_response, aps.seat_number AS approved_seat, b.approved_price::float AS approved_price, b.membership_id
  FROM booking_requests b JOIN libraries l ON l.id=b.library_id LEFT JOIN floors fl ON fl.id=b.floor_id LEFT JOIN seats s ON s.id=b.seat_id
  LEFT JOIN seats aps ON aps.id=b.approved_seat_id LEFT JOIN shift_templates sh ON sh.id=b.shift_id LEFT JOIN membership_plans mp ON mp.id=b.plan_id
  WHERE b.profile_id=$1`;

router.get('/bookings', wrap(async (req, res) => {
  const params: any[] = [me(req)];
  let filter = '';
  if (req.query.status) { params.push(String(req.query.status)); filter = ` AND b.status=$2`; }
  const { rows } = await query(`${MY_BOOKING_SQL}${filter} ORDER BY b.created_at DESC`, params);
  sendSuccess(res, rows);
}));

router.get('/bookings/:id', wrap(async (req, res) => {
  const { rows } = await query(`${MY_BOOKING_SQL} AND b.id=$2`, [me(req), req.params.id]);
  if (!rows[0]) throw new NotFoundError('Booking request');
  const b = rows[0];
  let payment = null;
  let allocation = null;
  if (b.status === 'approved') {
    const { rows: ms } = await query(
      `SELECT ms.id FROM memberships ms WHERE ms.booking_request_id=$1 ORDER BY ms.created_at DESC LIMIT 1`, [b.id]);
    const msId = ms[0]?.id ?? b.membership_id;
    if (msId) {
      payment = await feeTotals(null, { membershipId: msId });
      const { rows: a } = await query(`${MY_MEMBERSHIPS_SQL} AND ms.id=$2`, [me(req), msId]);
      if (a[0]) allocation = shapeMembership(a[0]);
    }
  }
  sendSuccess(res, { ...b, approved_allocation: allocation, payment });
}));

router.post('/bookings/:id/cancel', wrap(async (req, res) => {
  const { rows } = await query(
    `UPDATE booking_requests SET status='cancelled', decision_reason=COALESCE($3, 'Cancelled by student'), updated_at=NOW()
     WHERE id=$1 AND profile_id=$2 AND status='pending' RETURNING id, library_id, organization_id, request_no`,
    [req.params.id, me(req), optText(req.body?.reason, 500)]);
  if (!rows[0]) {
    const { rows: ex } = await query('SELECT status FROM booking_requests WHERE id=$1 AND profile_id=$2', [req.params.id, me(req)]);
    if (!ex[0]) throw new NotFoundError('Booking request');
    throw new ConflictError(`Only pending requests can be cancelled (this one is ${ex[0].status})`);
  }
  await logActivity(req, { action: 'booking.cancel', resourceType: 'booking_request', resourceId: rows[0].id, libraryId: rows[0].library_id, organizationId: rows[0].organization_id });
  sendSuccess(res, { id: rows[0].id, status: 'cancelled' }, 'Request cancelled');
}));

// ── S7 My membership ─────────────────────────────────────────────────────
router.get('/memberships', wrap(async (req, res) => {
  const rows = await myMemberships(me(req));
  const cur = currentOf(rows);
  const { rows: renewals } = await query(
    `SELECT b.id, b.request_no, b.membership_id, b.status, b.price::float AS price, mp.name AS plan, b.created_at, b.decided_at, b.decision_reason
     FROM booking_requests b LEFT JOIN membership_plans mp ON mp.id=b.plan_id WHERE b.profile_id=$1 AND b.kind='renewal' ORDER BY b.created_at DESC`, [me(req)]);
  sendSuccess(res, {
    current: cur ? shapeMembership(cur) : null,
    history: rows.map(r => {
      const s = shapeMembership(r);
      return { id: s.id, membership_id: s.membership_id, library: s.library, plan: s.plan, duration_days: s.duration_days, start_date: s.start_date, expiry_date: s.expiry_date, status: s.status, payment_status: s.payment_status };
    }),
    renewal_requests: renewals,
  });
}));

router.post('/memberships/:id/renewal', wrap(async (req, res) => {
  const rows = await myMemberships(me(req));
  const ms = rows.find(r => r.id === req.params.id);
  if (!ms) throw new NotFoundError('Membership');
  if (['cancelled', 'suspended'].includes(ms.raw_status)) throw new ConflictError(`A ${ms.raw_status} membership cannot be renewed`);
  if (!ms.seat_id) throw new ConflictError('This membership has no seat; please book a new seat instead');
  const planId = req.body?.plan_id ?? ms.plan_id;
  const out = await withTransaction(async (db) => {
    const { rows: plan } = await db.query('SELECT id, name, duration_days FROM membership_plans WHERE id=$1 AND library_id=$2 AND is_active', [planId, ms.library_id]);
    if (!plan[0]) throw new NotFoundError('Membership plan');
    const { rows: pending } = await db.query(`SELECT request_no FROM booking_requests WHERE membership_id=$1 AND kind='renewal' AND status='pending'`, [ms.id]);
    if (pending[0]) throw new ConflictError(`A renewal request (${pending[0].request_no}) is already waiting`);
    const today = istNow().date;
    const start = ms.end_date >= today ? addDays(ms.end_date, 1) : today;
    const price = await quotePrice(db, { seatId: ms.seat_id, shiftId: ms.shift_id, planId, date: start, renewal: true });
    const { rows: s } = await db.query('SELECT floor_id FROM seats WHERE id=$1', [ms.seat_id]);
    try {
      const { rows: b } = await db.query(
        `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, kind, membership_id, profile_id, member_id, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'renewal',$9,$10,$11,$12) RETURNING id, request_no, status, created_at`,
        [ms.organization_id, ms.library_id, s[0]?.floor_id ?? null, ms.seat_id, ms.shift_id, planId, plan[0].duration_days, price, ms.id, me(req), ms.member_id, optText(req.body?.remarks, 1000)]);
      await notifyLibrarians(db, ms.organization_id, ms.library_id, 'Renewal requested', `${ms.membership_no}: ${plan[0].name} from ${start} — ${b[0].request_no}`, { kind: 'renewal_request', booking_id: b[0].id });
      await logActivity(db, { action: 'membership.renewal_request', resourceType: 'booking_request', resourceId: b[0].id, libraryId: ms.library_id,
        organizationId: ms.organization_id, newValues: { membership_id: ms.id, plan: plan[0].name, price } }, req);
      return { ...b[0], price, plan: plan[0], start };
    } catch (e: any) {
      if (e?.code === '23505') throw new ConflictError('You already have a pending renewal at this library');
      throw e;
    }
  });
  sendSuccess(res, {
    id: out.id, request_no: out.request_no, status: out.status, renewal_price: out.price, plan: out.plan.name, duration_days: out.plan.duration_days,
    starts_on: out.start, ends_on: addDays(out.start, out.plan.duration_days - 1),
  }, 'Renewal request sent', 201);
}));

// ── S8 Attendance (GPS check-in only) ────────────────────────────────────
const MAX_ACCURACY_M = 100;

/** Whether `now` (minutes) falls in [start - window, end], handling shifts that cross midnight. */
function inShiftWindow(start: string, end: string, windowMin: number, now: number) {
  const s = toMinutes(start)!, e = toMinutes(end)!;
  const open = (s - windowMin + 1440) % 1440;
  if (e > s && s - windowMin >= 0) return now >= open && now <= e;
  // Window or shift wraps past midnight.
  return now >= open || now <= e;
}

async function attendanceContext(profileId: string) {
  const rows = await myMemberships(profileId);
  const today = istNow().date;
  const cur = rows.find(r => r.raw_status === 'active' && r.start_date <= today && r.end_date >= today) ?? null;
  if (!cur) {
    const latest = currentOf(rows);
    return { cur: null as any, latest, reason: latest ? (latest.raw_status === 'suspended' ? 'Your membership is suspended' : latest.status === 'expired' ? 'Your membership has expired' : 'Your membership is not active yet') : 'You do not have a membership yet' };
  }
  const [{ rows: lib }, { rows: member }, settings, { rows: holiday }] = await Promise.all([
    query(`SELECT id, name, latitude::float AS latitude, longitude::float AS longitude, attendance_radius_m, working_days FROM libraries WHERE id=$1`, [cur.library_id]),
    query('SELECT status::text AS status FROM members WHERE id=$1', [cur.member_id]),
    orgSettings(cur.organization_id),
    query(`SELECT name FROM library_holidays WHERE library_id=$1 AND (holiday_date=$2 OR (is_recurring AND to_char(holiday_date,'MM-DD')=to_char($2::date,'MM-DD'))) LIMIT 1`, [cur.library_id, today]),
  ]);
  const { rows: done } = await query(
    `SELECT id, check_in_time, verification FROM attendance_records WHERE member_id=$1 AND shift_template_id=$2 AND attendance_date=$3
       AND verification IS DISTINCT FROM 'gps_failed' LIMIT 1`, [cur.member_id, cur.shift_id, today]);
  const now = istNow();
  let reason: string | null = null;
  if (member[0]?.status === 'suspended') reason = 'Your account is suspended at this library';
  else if (holiday[0]) reason = `Library holiday: ${holiday[0].name}`;
  else if (Array.isArray(lib[0]?.working_days) && lib[0].working_days.length && !lib[0].working_days.includes(weekdayOf(today))) reason = 'The library is closed today';
  else if (done[0]) reason = 'You have already checked in for this shift today';
  else if (cur.shift_start && cur.shift_end && !inShiftWindow(cur.shift_start, cur.shift_end, settings.attendance.checkin_window_minutes, now.minutes)) {
    reason = `Check-in opens ${settings.attendance.checkin_window_minutes} min before your shift (${cur.shift_start}–${cur.shift_end})`;
  } else if (settings.attendance.gps_verification && (lib[0]?.latitude == null || lib[0]?.longitude == null)) reason = 'The library location is not set yet. Ask the librarian.';
  return { cur, lib: lib[0], settings, done: done[0] ?? null, reason, today };
}

router.get('/attendance/status', wrap(async (req, res) => {
  const ctx: any = await attendanceContext(me(req));
  if (!ctx.cur) {
    return sendSuccess(res, { library: ctx.latest?.library_name ?? null, shift: ctx.latest?.shift ?? null, membership_status: ctx.latest?.status ?? 'none',
      eligible: false, reason: ctx.reason, today: { status: 'not_checked_in' } });
  }
  const { rows: last } = await query(
    `SELECT check_in_time, verification, failure_reason, distance_m FROM attendance_records WHERE member_id=$1 AND attendance_date=$2 ORDER BY created_at DESC LIMIT 1`,
    [ctx.cur.member_id, ctx.today]);
  sendSuccess(res, {
    library: ctx.cur.library_name, library_id: ctx.cur.library_id, shift: ctx.cur.shift, shift_start: ctx.cur.shift_start, shift_end: ctx.cur.shift_end,
    membership_status: displayStatus(ctx.cur.raw_status, ctx.cur.end_date), eligible: !ctx.reason, reason: ctx.reason,
    gps_required: ctx.settings.attendance.gps_verification, radius_m: ctx.lib?.attendance_radius_m ?? ctx.settings.attendance.default_radius_m,
    max_accuracy_m: MAX_ACCURACY_M,
    today: ctx.done
      ? { status: 'checked_in', check_in_time: ctx.done.check_in_time, verification: ctx.done.verification, date: ctx.today }
      : { status: last[0]?.verification === 'gps_failed' ? 'failed' : 'not_checked_in', last_failure: last[0]?.verification === 'gps_failed' ? last[0].failure_reason : null, date: ctx.today },
  });
}));

router.post('/attendance/check-in', wrap(async (req, res) => {
  const lat = Number(req.body?.latitude), lng = Number(req.body?.longitude);
  const accuracy = req.body?.accuracy === undefined || req.body?.accuracy === null ? null : Number(req.body.accuracy);
  const ctx: any = await attendanceContext(me(req));
  if (!ctx.cur) throw new AppError(ctx.reason, 400, 'NOT_ELIGIBLE');
  if (ctx.done) throw new ConflictError('You have already checked in for this shift today');
  if (ctx.reason) throw new AppError(ctx.reason, 400, 'NOT_ELIGIBLE');
  const gps = ctx.settings.attendance.gps_verification;
  if (gps && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
    throw new AppError('Location is required. Allow location access and try again.', 400, 'VALIDATION_ERROR');
  }
  const radius = Number(ctx.lib?.attendance_radius_m ?? ctx.settings.attendance.default_radius_m);
  // Client GPS can be spoofed; the server still enforces radius, accuracy, shift window and one check-in per shift per day.
  const distance = gps && ctx.lib?.latitude != null ? Math.round(distanceMeters(lat, lng, ctx.lib.latitude, ctx.lib.longitude)) : null;
  let failure: string | null = null;
  if (gps) {
    if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy > MAX_ACCURACY_M)) failure = `GPS accuracy is too low (±${Math.round(accuracy || 0)} m). Move near a window and try again.`;
    else if (distance !== null && distance > radius) failure = `You are ${distance} m away from ${ctx.cur.library_name}. Check in from inside the library (within ${radius} m).`;
  }
  const params = [ctx.cur.member_id, ctx.cur.id, ctx.cur.shift_id, ctx.cur.seat_id, ctx.cur.organization_id, ctx.cur.branch_id, ctx.today,
    Number.isFinite(lat) ? lat : null, Number.isFinite(lng) ? lng : null, distance, accuracy === null ? null : Math.round(accuracy)];
  if (failure) {
    await query(
      `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, seat_id, organization_id, branch_id, attendance_date,
         check_in_time, status, check_in_method, latitude, longitude, distance_m, accuracy_m, verification, failure_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),'absent','location',$8,$9,$10,$11,'gps_failed',$12)`, [...params, failure]);
    return res.status(400).json({ success: false, error: { message: failure, code: 'GPS_VERIFICATION_FAILED' },
      data: { verification: 'gps_failed', distance_m: distance, accuracy_m: accuracy, radius_m: radius, failure_reason: failure } });
  }
  try {
    const { rows } = await query(
      `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, seat_id, organization_id, branch_id, attendance_date,
         check_in_time, status, check_in_method, latitude, longitude, distance_m, accuracy_m, verification)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),'present','location',$8,$9,$10,$11,'gps_verified') RETURNING id, check_in_time`, params);
    sendSuccess(res, {
      id: rows[0].id, status: 'present', verification: 'gps_verified', check_in_time: rows[0].check_in_time, date: ctx.today,
      distance_m: distance, library: ctx.cur.library_name, shift: ctx.cur.shift,
    }, 'Attendance marked', 201);
  } catch (e: any) {
    if (e?.code === '23505') throw new ConflictError('You have already checked in for this shift today');
    throw e;
  }
}));

router.get('/attendance/history', wrap(async (req, res) => {
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : istNow().date.slice(0, 7);
  const first = `${month}-01`;
  const last = addDays(addDays(first, 32).slice(0, 8) + '01', -1);
  const today = istNow().date;
  const { rows: records } = await query(
    `SELECT ar.id, ar.attendance_date AS date, l.name AS library, sh.name AS shift, ar.check_in_time, ar.status::text AS status,
            ar.verification, ar.failure_reason, ar.distance_m
     FROM attendance_records ar JOIN members m ON m.id=ar.member_id JOIN libraries l ON l.id=m.library_id
     LEFT JOIN shift_templates sh ON sh.id=ar.shift_template_id
     WHERE m.profile_id=$1 AND ar.attendance_date BETWEEN $2 AND $3 ORDER BY ar.attendance_date DESC, ar.check_in_time DESC`,
    [me(req), first, last]);
  const { rows: spans } = await query(
    `SELECT ms.start_date, ms.end_date, l.working_days, l.id AS library_id FROM memberships ms JOIN members m ON m.id=ms.member_id
     JOIN libraries l ON l.id=m.library_id WHERE m.profile_id=$1 AND ms.status::text IN ('active','expired','suspended') AND ms.start_date <= $3 AND ms.end_date >= $2`,
    [me(req), first, last]);
  const libIds = [...new Set(spans.map(s => s.library_id))];
  const { rows: hols } = libIds.length ? await query(
    `SELECT holiday_date, is_recurring FROM library_holidays WHERE library_id = ANY($1::uuid[])`, [libIds]) : { rows: [] as any[] };
  const present = new Set(records.filter(r => r.verification !== 'gps_failed').map(r => String(r.date).slice(0, 10)));
  const days: { date: string; status: string }[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const span = spans.find(s => s.start_date <= d && s.end_date >= d);
    const isHoliday = hols.some(h => String(h.holiday_date).slice(0, 10) === d || (h.is_recurring && String(h.holiday_date).slice(5, 10) === d.slice(5)))
      || (span && Array.isArray(span.working_days) && span.working_days.length > 0 && !span.working_days.includes(weekdayOf(d)));
    let status = 'none';
    if (present.has(d)) status = 'present';
    else if (span && isHoliday) status = 'holiday';
    else if (span && d <= today) status = d === today ? 'pending' : 'absent';
    days.push({ date: d, status });
  }
  sendSuccess(res, { month, records, calendar: days });
}));

// ── S9 Payments ──────────────────────────────────────────────────────────
router.get('/payments', wrap(async (req, res) => {
  const { rows: fees } = await query(
    `SELECT COALESCE(SUM(fr.amount_due),0)::float AS total, COALESCE(SUM(${FEE_PAID_SQL}),0)::float AS paid
     FROM fee_records fr JOIN members m ON m.id=fr.member_id WHERE m.profile_id=$1`, [me(req)]);
  const { rows } = await query(
    `SELECT pt.id, pt.receipt_number, pt.payment_date AS date, pt.amount::float AS amount, pt.payment_method::text AS payment_method,
            CASE WHEN pt.transaction_type='refund' THEN 'refunded' ELSE pt.status::text END AS payment_status, pt.transaction_type,
            l.name AS library, ms.membership_no
     FROM payment_transactions pt JOIN members m ON m.id=pt.member_id JOIN libraries l ON l.id=m.library_id
     LEFT JOIN memberships ms ON ms.id=pt.membership_id WHERE m.profile_id=$1 AND pt.status='completed' ORDER BY pt.payment_date DESC`, [me(req)]);
  const total = money(fees[0].total), paid = money(fees[0].paid);
  const lastPayment = rows.find(r => r.transaction_type !== 'refund');
  sendSuccess(res, {
    summary: { total_fee: total, total_paid: paid, remaining: money(Math.max(0, total - paid)), last_payment_date: lastPayment?.date ?? null, payment_status: paymentStatus(total, paid) },
    payments: rows,
  });
}));

// ── S10 To-do & notes ────────────────────────────────────────────────────
const TASK_PRIORITIES = ['low', 'medium', 'high'];
function taskFields(b: any, partial: boolean) {
  const out: Record<string, any> = {};
  if (!partial || b.title !== undefined) out.title = requireText(b.title, 'Task title', 1, 200);
  if (b.description !== undefined) out.description = optText(b.description, 2000);
  if (b.subject !== undefined) out.subject = optText(b.subject, 80);
  if (b.due_date !== undefined) out.due_date = b.due_date ? isoDate(b.due_date, 'Due date') : null;
  if (b.priority !== undefined) {
    if (!TASK_PRIORITIES.includes(b.priority)) throw new AppError('Priority must be low, medium or high', 400, 'VALIDATION_ERROR');
    out.priority = b.priority;
  }
  if (b.reminder_at !== undefined) {
    if (b.reminder_at && Number.isNaN(Date.parse(b.reminder_at))) throw new AppError('Reminder time is invalid', 400, 'VALIDATION_ERROR');
    out.reminder_at = b.reminder_at || null;
  }
  if (b.is_done !== undefined || b.status !== undefined) out.is_done = b.is_done !== undefined ? !!b.is_done : b.status === 'completed';
  return out;
}
const TASK_COLS = `id, title, description, subject, due_date, priority, reminder_at, is_done,
  CASE WHEN is_done THEN 'completed' WHEN due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN 'overdue' ELSE 'pending' END AS status, created_at, updated_at`;

router.get('/todos', wrap(async (req, res) => {
  const today = istNow().date;
  const params: any[] = [me(req)];
  const where = ['profile_id=$1'];
  if (req.query.search) { params.push(String(req.query.search)); where.push(`(title ILIKE '%' || $${params.length} || '%' OR subject ILIKE '%' || $${params.length} || '%')`); }
  if (req.query.subject) { params.push(String(req.query.subject)); where.push(`subject = $${params.length}`); }
  if (req.query.priority) { params.push(String(req.query.priority)); where.push(`priority = $${params.length}`); }
  if (req.query.from) { params.push(isoDate(req.query.from, 'from')); where.push(`due_date >= $${params.length}`); }
  if (req.query.to) { params.push(isoDate(req.query.to, 'to')); where.push(`due_date <= $${params.length}`); }
  const status = req.query.status as string | undefined;
  if (status === 'completed') where.push('is_done');
  if (status === 'pending') where.push('NOT is_done');
  if (status === 'overdue') where.push(`NOT is_done AND due_date < '${today}'::date`);
  if (status === 'today') where.push(`due_date = '${today}'::date`);
  const { rows } = await query(`SELECT ${TASK_COLS} FROM study_tasks WHERE ${where.join(' AND ')} ORDER BY is_done, due_date NULLS LAST, created_at DESC LIMIT 500`, params);
  const { rows: s } = await query(
    `SELECT COUNT(*) FILTER (WHERE due_date=$2)::int AS today, COUNT(*) FILTER (WHERE NOT is_done)::int AS pending,
            COUNT(*) FILTER (WHERE is_done)::int AS completed, COUNT(*) FILTER (WHERE NOT is_done AND due_date < $2)::int AS overdue
     FROM study_tasks WHERE profile_id=$1`, [me(req), today]);
  sendSuccess(res, { summary: s[0], items: rows });
}));

router.post('/todos', wrap(async (req, res) => {
  const f = taskFields(req.body ?? {}, false);
  const keys = Object.keys(f);
  const { rows } = await query(
    `INSERT INTO study_tasks (profile_id, ${keys.join(', ')}) VALUES ($1, ${keys.map((_, i) => `$${i + 2}`).join(', ')}) RETURNING ${TASK_COLS}`,
    [me(req), ...keys.map(k => f[k])]);
  sendSuccess(res, rows[0], 'Task added', 201);
}));

router.patch('/todos/:id', wrap(async (req, res) => {
  const f = taskFields(req.body ?? {}, true);
  const keys = Object.keys(f);
  if (!keys.length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  const { rows } = await query(
    `UPDATE study_tasks SET ${keys.map((k, i) => `${k}=$${i + 3}`).join(', ')}, updated_at=NOW() WHERE id=$1 AND profile_id=$2 RETURNING ${TASK_COLS}`,
    [req.params.id, me(req), ...keys.map(k => f[k])]);
  if (!rows[0]) throw new NotFoundError('Task');
  sendSuccess(res, rows[0]);
}));

router.delete('/todos/:id', wrap(async (req, res) => {
  const { rows } = await query('DELETE FROM study_tasks WHERE id=$1 AND profile_id=$2 RETURNING id', [req.params.id, me(req)]);
  if (!rows[0]) throw new NotFoundError('Task');
  sendSuccess(res, { id: rows[0].id }, 'Task deleted');
}));

router.get('/notes', wrap(async (req, res) => {
  const params: any[] = [me(req)];
  let filter = '';
  if (req.query.search) { params.push(String(req.query.search)); filter = ` AND (title ILIKE '%' || $2 || '%' OR body ILIKE '%' || $2 || '%')`; }
  const { rows } = await query(`SELECT id, title, body, created_at, updated_at FROM student_notes WHERE profile_id=$1${filter} ORDER BY updated_at DESC`, params);
  sendSuccess(res, rows);
}));

router.post('/notes', wrap(async (req, res) => {
  const title = requireText(req.body?.title, 'Title', 1, 200);
  const body = optText(req.body?.body, 20000) ?? '';
  const { rows } = await query(`INSERT INTO student_notes (profile_id, title, body) VALUES ($1,$2,$3) RETURNING id, title, body, created_at, updated_at`, [me(req), title, body]);
  sendSuccess(res, rows[0], 'Note saved', 201);
}));

router.patch('/notes/:id', wrap(async (req, res) => {
  const sets: Record<string, any> = {};
  if (req.body?.title !== undefined) sets.title = requireText(req.body.title, 'Title', 1, 200);
  if (req.body?.body !== undefined) sets.body = optText(req.body.body, 20000) ?? '';
  const keys = Object.keys(sets);
  if (!keys.length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  const { rows } = await query(
    `UPDATE student_notes SET ${keys.map((k, i) => `${k}=$${i + 3}`).join(', ')}, updated_at=NOW() WHERE id=$1 AND profile_id=$2 RETURNING id, title, body, created_at, updated_at`,
    [req.params.id, me(req), ...keys.map(k => sets[k])]);
  if (!rows[0]) throw new NotFoundError('Note');
  sendSuccess(res, rows[0]);
}));

router.delete('/notes/:id', wrap(async (req, res) => {
  const { rows } = await query('DELETE FROM student_notes WHERE id=$1 AND profile_id=$2 RETURNING id', [req.params.id, me(req)]);
  if (!rows[0]) throw new NotFoundError('Note');
  sendSuccess(res, { id: rows[0].id }, 'Note deleted');
}));

// ── S11 Complaints ───────────────────────────────────────────────────────
router.post('/complaints', wrap(async (req, res) => {
  const b = req.body ?? {};
  const category = String(b.category ?? '').toLowerCase();
  if (!COMPLAINT_CATEGORIES.includes(category)) throw new AppError(`Category must be one of: ${COMPLAINT_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR');
  const title = requireText(b.title, 'Complaint title', 3, 160);
  const description = requireText(b.description, 'Description', 5, 2000);
  const photos: string[] = Array.isArray(b.photos) ? b.photos.filter((p: any) => typeof p === 'string' && p.length <= 500).slice(0, 5) : [];
  const rows = await myMemberships(me(req));
  const pool = b.library_id ? rows.filter(r => r.library_id === b.library_id) : rows;
  const cur = currentOf(pool);
  if (!cur) throw new AppError('You can raise a complaint once you are a member of a library', 400, 'NOT_A_MEMBER');
  const { rows: c } = await query(
    `INSERT INTO complaints (organization_id, library_id, branch_id, member_id, profile_id, category, title, description, photos, photo_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, ticket_no, status, priority, created_at`,
    [cur.organization_id, cur.library_id, cur.branch_id, cur.member_id, me(req), category, title, description, photos, photos[0] ?? null]);
  await notifyLibrarians(null, cur.organization_id, cur.library_id, `New complaint ${c[0].ticket_no}`, title, { kind: 'complaint', complaint_id: c[0].id });
  await logActivity(req, { action: 'complaint.create', resourceType: 'complaint', resourceId: c[0].id, libraryId: cur.library_id, organizationId: cur.organization_id, newValues: { category, title } });
  sendSuccess(res, { id: c[0].id, ticket_id: c[0].ticket_no, ticket_no: c[0].ticket_no, status: c[0].status, priority: c[0].priority, submitted_at: c[0].created_at }, 'Complaint submitted', 201);
}));

const MY_COMPLAINT_SQL = `
  SELECT c.id, c.ticket_no AS ticket_id, c.ticket_no, c.title, c.category, c.description, c.photos, c.priority, c.status, c.created_at AS date,
         c.updated_at, c.resolution_proof_url, l.name AS library,
         (SELECT r.message FROM complaint_responses r WHERE r.complaint_id=c.id AND r.author_role <> 'student' ORDER BY r.created_at DESC LIMIT 1) AS librarian_response
  FROM complaints c JOIN libraries l ON l.id=c.library_id WHERE c.profile_id=$1`;

router.get('/complaints', wrap(async (req, res) => {
  const { rows } = await query(`${MY_COMPLAINT_SQL} ORDER BY c.created_at DESC`, [me(req)]);
  sendSuccess(res, rows);
}));

router.get('/complaints/:id', wrap(async (req, res) => {
  const { rows } = await query(`${MY_COMPLAINT_SQL} AND c.id=$2`, [me(req), req.params.id]);
  if (!rows[0]) throw new NotFoundError('Complaint');
  const responses = await complaintResponses(rows[0].id);
  sendSuccess(res, {
    ...rows[0], submission_time: rows[0].date, responses,
    resolution: rows[0].status === 'resolved' ? { resolved_at: rows[0].updated_at, proof_url: rows[0].resolution_proof_url, note: rows[0].librarian_response } : null,
  });
}));

export default router;
