import { Router, Request } from 'express';
import { z } from 'zod';
import { pool, query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/audit';
import { seatStatusesForShift } from '../../utils/seats';
import { resolvePricesBatch } from '../../utils/pricing';
import { orgOf, ownLibrary, todayIST, optUuid } from './common';

const router = Router();

async function ownFloor(req: Request, floorId: string) {
  const { rows } = await query(
    `SELECT f.*, (SELECT b.id FROM library_branches b WHERE b.library_id = f.library_id ORDER BY b.is_main_branch DESC, b.created_at LIMIT 1) AS branch_id
     FROM floors f WHERE f.id = $1 AND f.organization_id = $2`, [floorId, orgOf(req)]);
  if (!rows[0]) throw new NotFoundError('Floor');
  return rows[0];
}
async function ownSeat(req: Request, seatId: string) {
  const { rows } = await query(
    `SELECT s.*, s.status::text AS status, b.library_id FROM seats s JOIN library_branches b ON b.id = s.branch_id
     WHERE s.id = $1 AND s.organization_id = $2`, [seatId, orgOf(req)]);
  if (!rows[0]) throw new NotFoundError('Seat');
  return rows[0];
}

// ── Floors ────────────────────────────────────────────────────────────────
const floorSchema = z.object({
  name: z.string().trim().min(1).max(80),
  floor_number: z.coerce.number().int().min(-5).max(200),
  description: z.string().trim().max(500).nullable().optional(),
  max_capacity: z.coerce.number().int().min(0).max(5000).nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

router.get('/libraries/:id/floors', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query(
      `SELECT f.*,
         (SELECT COUNT(*) FROM seats s WHERE s.floor_id = f.id AND s.is_active)::int AS total_seats,
         (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa JOIN seats s ON s.id = sa.seat_id
            WHERE s.floor_id = f.id AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS occupied_seats,
         (SELECT COUNT(*) FROM seats s WHERE s.floor_id = f.id AND s.is_active AND s.status::text IN ('blocked','maintenance'))::int AS unusable_seats
       FROM floors f WHERE f.library_id = $1 ORDER BY f.floor_number`, [req.params.id, todayIST()]);
    return sendSuccess(res, rows.map((f: any) => ({ ...f, available_seats: Math.max(0, f.total_seats - f.occupied_seats - f.unusable_seats) })));
  } catch (err) { next(err); }
});

router.post('/libraries/:id/floors', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const b = floorSchema.parse(req.body);
    const { rows } = await query(
      `INSERT INTO floors (organization_id, library_id, name, floor_number, description, max_capacity, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [orgOf(req), req.params.id, b.name, b.floor_number, b.description ?? null, b.max_capacity ?? null, b.status ?? 'active']
    ).catch((e) => { if (e.code === '23505') throw new ConflictError('A floor with this number already exists'); throw e; });
    await logActivity(req, { action: 'floor.created', resourceType: 'floor', resourceId: rows[0].id, libraryId: req.params.id, newValues: b });
    return sendSuccess(res, rows[0], 'Floor added', 201);
  } catch (err) { next(err); }
});

router.patch('/floors/:id', async (req, res, next) => {
  try {
    const before = await ownFloor(req, req.params.id!);
    const b = floorSchema.partial().parse(req.body);
    const cols = Object.keys(b).filter(k => (b as any)[k] !== undefined);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    const { rows } = await query(`UPDATE floors SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id, ...cols.map(c => (b as any)[c])]);
    if (b.floor_number !== undefined) await query('UPDATE seats SET floor = $2 WHERE floor_id = $1', [req.params.id, b.floor_number]);
    await logActivity(req, { action: 'floor.updated', resourceType: 'floor', resourceId: req.params.id, libraryId: before.library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, before[c]])), newValues: b });
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

router.delete('/floors/:id', async (req, res, next) => {
  try {
    const f = await ownFloor(req, req.params.id!);
    const { rows } = await query('SELECT COUNT(*)::int AS n FROM seats WHERE floor_id = $1 AND is_active', [req.params.id]);
    if (rows[0].n > 0) throw new ConflictError('Remove or move this floor’s seats first, or mark the floor inactive');
    await query('DELETE FROM floors WHERE id = $1', [req.params.id]);
    await logActivity(req, { action: 'floor.deleted', resourceType: 'floor', resourceId: req.params.id, libraryId: f.library_id, oldValues: f });
    return sendSuccess(res, { deleted: true });
  } catch (err) { next(err); }
});

// ── Seats ─────────────────────────────────────────────────────────────────
const CATEGORIES = ['standard', 'premium', 'ac', 'cabin', 'window'] as const;
const SEAT_STATUS = ['available', 'reserved', 'blocked', 'maintenance'] as const;

/** Layout for one floor + shift: per-seat status (occupied derived per shift), assigned student and price. */
router.get('/floors/:id/seats', async (req, res, next) => {
  try {
    const floor = await ownFloor(req, req.params.id!);
    const { rows: seats } = await query(
      `SELECT s.id, s.seat_number, s.label, s.category, s.status::text AS seat_status, s.is_active, s.floor_id
       FROM seats s WHERE s.floor_id = $1 ORDER BY length(s.seat_number), s.seat_number`, [req.params.id]);
    const { rows: shifts } = await query(
      `SELECT id, name, to_char(start_time,'HH24:MI') AS start_time, to_char(end_time,'HH24:MI') AS end_time, is_active
       FROM shift_templates WHERE branch_id = $1 ORDER BY start_time`, [floor.branch_id]);
    const shiftId = optUuid(req.query.shift_id) ?? shifts.find((s: any) => s.is_active)?.id ?? null;
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : todayIST();
    const statuses = shiftId ? await seatStatusesForShift(null, { seatIds: seats.map((s: any) => s.id), shiftId, from: date, to: date }) : new Map();
    const { rows: plans } = await query(
      `SELECT id, name, duration_days FROM membership_plans WHERE library_id = $1 AND is_active ORDER BY duration_days LIMIT 1`, [floor.library_id]);
    const planId = optUuid(req.query.plan_id) ?? plans[0]?.id;
    const prices = planId ? await resolvePricesBatch(null, { libraryId: floor.library_id, seats, shiftId, planId, date }) : new Map();
    return sendSuccess(res, {
      floor: { id: floor.id, name: floor.name, floor_number: floor.floor_number, library_id: floor.library_id },
      shift_id: shiftId, shifts, date, plan: plans[0] ?? null,
      seats: seats.map((s: any) => {
        const st = statuses.get(s.id);
        return {
          id: s.id, seat_number: s.seat_number, label: s.label, category: s.category, floor_name: floor.name,
          seat_status: s.seat_status, status: st?.status ?? (s.is_active ? s.seat_status : 'blocked'),
          assigned_student: st?.allocation ? { member_id: st.allocation.member_id, name: st.allocation.student_name, until: st.allocation.end_date } : null,
          price: prices.get(s.id)?.price ?? null,
        };
      }),
    });
  } catch (err) { next(err); }
});

const bulkSchema = z.object({
  seat_number: z.string().trim().min(1).max(20).optional(),
  prefix: z.string().trim().max(10).optional(),
  start_number: z.coerce.number().int().min(0).max(9999).optional(),
  end_number: z.coerce.number().int().min(0).max(9999).optional(),
  count: z.coerce.number().int().min(1).max(500).optional(),
  category: z.enum(CATEGORIES).optional(),
  status: z.enum(SEAT_STATUS).optional(),
});

router.post('/floors/:id/seats', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const floor = await ownFloor(req, req.params.id!);
    const b = bulkSchema.parse(req.body);
    let numbers: string[];
    if (b.seat_number) numbers = [b.seat_number];
    else {
      const start = b.start_number ?? 1;
      const end = b.end_number ?? (b.count ? start + b.count - 1 : undefined);
      if (end === undefined || end < start) throw new AppError('Give a seat number, or a start number with an end number or count', 400, 'VALIDATION_ERROR');
      if (end - start + 1 > 500) throw new AppError('Add at most 500 seats at once', 400, 'VALIDATION_ERROR');
      const width = Math.max(2, String(end).length);
      numbers = Array.from({ length: end - start + 1 }, (_, i) => `${b.prefix ?? ''}${String(start + i).padStart(width, '0')}`);
    }
    await client.query('BEGIN');
    const created: any[] = [];
    const skipped: string[] = [];
    for (const n of numbers) {
      const { rows } = await client.query(
        `INSERT INTO seats (branch_id, organization_id, seat_number, floor, floor_id, category, seat_type, status)
         VALUES ($1,$2,$3,$4,$5,$6,$6,$7) ON CONFLICT (branch_id, seat_number) DO NOTHING RETURNING id, seat_number`,
        [floor.branch_id, orgOf(req), n, floor.floor_number, floor.id, b.category ?? 'standard', b.status ?? 'available']
      );
      if (rows[0]) created.push(rows[0]); else skipped.push(n);
    }
    await logActivity(client, { action: 'seats.created', resourceType: 'floor', resourceId: floor.id, libraryId: floor.library_id,
      newValues: { count: created.length, from: numbers[0], to: numbers[numbers.length - 1], category: b.category ?? 'standard' } }, req);
    await client.query('COMMIT');
    return sendSuccess(res, { created: created.length, skipped, seats: created }, `${created.length} seat(s) added`, 201);
  } catch (err) { await client.query('ROLLBACK').catch(() => {}); next(err); } finally { client.release(); }
});

router.patch('/seats/:id', async (req, res, next) => {
  try {
    const before = await ownSeat(req, req.params.id!);
    const b = z.object({
      seat_number: z.string().trim().min(1).max(20).optional(),
      category: z.enum(CATEGORIES).optional(),
      status: z.enum(SEAT_STATUS).optional(),
      floor_id: z.string().uuid().optional(),
      is_active: z.boolean().optional(),
    }).parse(req.body);
    if (b.floor_id) await ownFloor(req, b.floor_id);
    const cols = Object.keys(b).filter(k => (b as any)[k] !== undefined);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    const vals = cols.map(c => (b as any)[c]);
    const extra = b.category ? ', seat_type = category' : '';
    const { rows } = await query(`UPDATE seats SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}${extra}, updated_at = NOW() WHERE id = $1 RETURNING *, status::text AS status`,
      [req.params.id, ...vals]).catch((e) => { if (e.code === '23505') throw new ConflictError('That seat number is already used'); throw e; });
    const action = b.status === 'blocked' ? 'seat.blocked' : b.status === 'maintenance' ? 'seat.maintenance' : b.status === 'available' && before.status !== 'available' ? 'seat.unblocked' : 'seat.updated';
    await logActivity(req, { action, resourceType: 'seat', resourceId: req.params.id, libraryId: before.library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, before[c]])), newValues: b });
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

router.get('/seats/:id/history', async (req, res, next) => {
  try {
    const seat = await ownSeat(req, req.params.id!);
    const { rows } = await query(
      `SELECT sa.id, m.full_name AS student_name, m.membership_number AS student_id, st.name AS shift_name,
              sa.start_date::text AS start_date, sa.end_date::text AS end_date, sa.is_active, sa.allocated_at,
              ms.agreed_fee::float AS agreed_fee, p.full_name AS allocated_by
       FROM seat_allocations sa LEFT JOIN members m ON m.id = sa.member_id
       LEFT JOIN shift_templates st ON st.id = sa.shift_template_id
       LEFT JOIN memberships ms ON ms.id = sa.membership_id LEFT JOIN profiles p ON p.id = sa.allocated_by
       WHERE sa.seat_id = $1 ORDER BY sa.start_date DESC`, [req.params.id]);
    return sendSuccess(res, { seat: { id: seat.id, seat_number: seat.seat_number, category: seat.category, status: seat.status }, history: rows });
  } catch (err) { next(err); }
});

// ── Shifts ────────────────────────────────────────────────────────────────
const time = z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/, 'Use HH:MM');
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const shiftSchema = z.object({
  name: z.string().trim().min(1).max(60),
  start_time: time,
  end_time: time,
  working_days: z.array(z.enum(DAYS)).min(1).optional(),
  capacity: z.coerce.number().int().min(0).max(5000).optional(),
  price: z.coerce.number().min(0).max(1000000).optional(),
  booking_open: z.boolean().optional(),
  is_active: z.boolean().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

const SHIFT_SELECT = `SELECT st.id, st.name, st.description, to_char(st.start_time,'HH24:MI') AS start_time, to_char(st.end_time,'HH24:MI') AS end_time,
  st.is_overnight, st.capacity, st.applicable_days::text[] AS working_days, st.base_fee::float AS price, st.booking_open, st.is_active,
  (SELECT COUNT(DISTINCT sa.member_id) FROM seat_allocations sa WHERE sa.shift_template_id = st.id AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS assigned_students
  FROM shift_templates st`;

router.get('/libraries/:id/shifts', async (req, res, next) => {
  try {
    const lib = await ownLibrary(req, req.params.id!);
    const { rows } = await query(`${SHIFT_SELECT} WHERE st.branch_id = $1 ORDER BY st.start_time`, [lib.branch_id, todayIST()]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

function shiftCols(b: z.infer<typeof shiftSchema> | Partial<z.infer<typeof shiftSchema>>) {
  const map: Record<string, any> = {};
  if (b.name !== undefined) map.name = b.name;
  if (b.description !== undefined) map.description = b.description;
  if (b.start_time !== undefined) map.start_time = b.start_time;
  if (b.end_time !== undefined) map.end_time = b.end_time;
  if (b.working_days !== undefined) map.applicable_days = b.working_days;
  if (b.capacity !== undefined) map.capacity = b.capacity;
  if (b.price !== undefined) map.base_fee = b.price;
  if (b.booking_open !== undefined) map.booking_open = b.booking_open;
  if (b.is_active !== undefined) map.is_active = b.is_active;
  return map;
}

router.post('/libraries/:id/shifts', async (req, res, next) => {
  try {
    const lib = await ownLibrary(req, req.params.id!);
    const b = shiftSchema.parse(req.body);
    if (b.start_time === b.end_time) throw new AppError('Start and end time must differ', 400, 'VALIDATION_ERROR');
    const map = shiftCols(b);
    const cols = Object.keys(map);
    const overnight = b.end_time < b.start_time;
    const { rows } = await query(
      `INSERT INTO shift_templates (branch_id, organization_id, is_overnight ${cols.map(c => ', ' + c).join('')})
       VALUES ($1,$2,$3 ${cols.map((c, i) => (c === 'applicable_days' ? `, $${i + 4}::shift_day[]` : `, $${i + 4}`)).join('')}) RETURNING id`,
      [lib.branch_id, orgOf(req), overnight, ...cols.map(c => map[c])]);
    const { rows: out } = await query(`${SHIFT_SELECT} WHERE st.id = $1`, [rows[0].id, todayIST()]);
    await logActivity(req, { action: 'shift.created', resourceType: 'shift', resourceId: rows[0].id, libraryId: lib.id, newValues: b });
    return sendSuccess(res, out[0], 'Shift created', 201);
  } catch (err) { next(err); }
});

router.patch('/shifts/:id', async (req, res, next) => {
  try {
    const { rows: ex } = await query(
      `SELECT st.*, to_char(st.start_time,'HH24:MI') AS start_hm, to_char(st.end_time,'HH24:MI') AS end_hm, b.library_id
       FROM shift_templates st JOIN library_branches b ON b.id = st.branch_id WHERE st.id = $1 AND st.organization_id = $2`, [req.params.id, orgOf(req)]);
    if (!ex[0]) throw new NotFoundError('Shift');
    const b = shiftSchema.partial().parse(req.body);
    const map = shiftCols(b);
    const cols = Object.keys(map);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    const start = b.start_time ?? ex[0].start_hm; const end = b.end_time ?? ex[0].end_hm;
    if (start === end) throw new AppError('Start and end time must differ', 400, 'VALIDATION_ERROR');
    await query(
      `UPDATE shift_templates SET ${cols.map((c, i) => (c === 'applicable_days' ? `${c} = $${i + 2}::shift_day[]` : `${c} = $${i + 2}`)).join(', ')},
         is_overnight = $${cols.length + 2}, updated_at = NOW() WHERE id = $1`,
      [req.params.id, ...cols.map(c => map[c]), end < start]);
    const { rows: out } = await query(`${SHIFT_SELECT} WHERE st.id = $1`, [req.params.id, todayIST()]);
    await logActivity(req, { action: 'shift.updated', resourceType: 'shift', resourceId: req.params.id, libraryId: ex[0].library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, ex[0][c]])), newValues: b });
    return sendSuccess(res, out[0]);
  } catch (err) { next(err); }
});

// ── Membership plans ──────────────────────────────────────────────────────
const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  duration_days: z.coerce.number().int().min(1).max(1095),
  base_fee: z.coerce.number().min(0).max(1000000),
  description: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});
const durationType = (d: number) => (d <= 1 ? 'daily' : d <= 7 ? 'weekly' : d <= 31 ? 'monthly' : d <= 92 ? 'quarterly' : d <= 183 ? 'half_yearly' : 'yearly');

router.get('/libraries/:id/plans', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const { rows } = await query(
      `SELECT id, name, description, duration_days, base_fee::float AS base_fee, is_active, display_order FROM membership_plans
       WHERE library_id = $1 ORDER BY duration_days`, [req.params.id]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.post('/libraries/:id/plans', async (req, res, next) => {
  try {
    await ownLibrary(req, req.params.id!);
    const b = planSchema.parse(req.body);
    const { rows } = await query(
      `INSERT INTO membership_plans (library_id, organization_id, name, description, duration_days, duration_type, base_fee, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, name, description, duration_days, base_fee::float AS base_fee, is_active`,
      [req.params.id, orgOf(req), b.name, b.description ?? null, b.duration_days, durationType(b.duration_days), b.base_fee, b.is_active ?? true]);
    await logActivity(req, { action: 'plan.created', resourceType: 'membership_plan', resourceId: rows[0].id, libraryId: req.params.id, newValues: b });
    return sendSuccess(res, rows[0], 'Plan created', 201);
  } catch (err) { next(err); }
});

router.patch('/plans/:id', async (req, res, next) => {
  try {
    const { rows: ex } = await query('SELECT * FROM membership_plans WHERE id = $1 AND organization_id = $2', [req.params.id, orgOf(req)]);
    if (!ex[0]) throw new NotFoundError('Membership plan');
    const b = planSchema.partial().parse(req.body);
    const cols = Object.keys(b).filter(k => (b as any)[k] !== undefined);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    const extra = b.duration_days ? `, duration_type = '${durationType(b.duration_days)}'` : '';
    const { rows } = await query(
      `UPDATE membership_plans SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}${extra}, updated_at = NOW() WHERE id = $1
       RETURNING id, name, description, duration_days, base_fee::float AS base_fee, is_active`, [req.params.id, ...cols.map(c => (b as any)[c])]);
    await logActivity(req, { action: 'plan.updated', resourceType: 'membership_plan', resourceId: req.params.id, libraryId: ex[0].library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, ex[0][c]])), newValues: b });
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

export default router;
