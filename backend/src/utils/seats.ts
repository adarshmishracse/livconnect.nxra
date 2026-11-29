import { query } from '../db/pool';
import { toMinutes } from './time';

type Queryable = { query: (text: string, params?: any[]) => Promise<any> };

export type SeatShiftStatus = 'available' | 'occupied' | 'reserved' | 'maintenance' | 'blocked';

export interface SeatShiftInfo {
  seat_id: string;
  status: SeatShiftStatus;
  /** Present when occupied: the allocation that holds the seat. */
  allocation: null | {
    allocation_id: string; membership_id: string; member_id: string; student_name: string | null;
    shift_id: string; shift_name: string; start_date: string; end_date: string; agreed_fee: number | null;
  };
  pending_booking_id: string | null;
}

/** [start, end) minutes for a shift; overnight shifts extend past midnight (end + 1440). */
function interval(start: string, end: string): [number, number] {
  const s = toMinutes(start) ?? 0;
  let e = toMinutes(end) ?? 0;
  if (e <= s) e += 1440;
  return [s, e];
}

export function shiftsOverlap(a: { start_time: string; end_time: string }, b: { start_time: string; end_time: string }): boolean {
  const [as, ae] = interval(a.start_time, a.end_time);
  const [bs, be] = interval(b.start_time, b.end_time);
  // Compare against b shifted by a day too, so 22:00–06:00 overlaps 05:00–09:00.
  return [0, 1440, -1440].some(off => as < be + off && bs + off < ae);
}

/**
 * Status of many seats for one shift over a date range. A seat is occupied when an active allocation
 * on it covers any of the dates in a shift whose hours overlap the requested shift — so one seat can
 * serve different students in non-overlapping shifts. Seat-level blocked/maintenance/reserved wins;
 * a pending booking request for an overlapping shift shows the seat as reserved.
 */
export async function seatStatusesForShift(
  db: Queryable | null,
  opts: { seatIds: string[]; shiftId: string; from: string; to: string }
): Promise<Map<string, SeatShiftInfo>> {
  const run = (t: string, p: any[]) => (db ? db.query(t, p) : query(t, p));
  const out = new Map<string, SeatShiftInfo>();
  if (!opts.seatIds.length) return out;

  const { rows: shiftRows } = await run(
    `SELECT id, to_char(start_time,'HH24:MI') AS start_time, to_char(end_time,'HH24:MI') AS end_time FROM shift_templates WHERE id = $1`,
    [opts.shiftId]
  );
  const target = shiftRows[0];

  const [{ rows: seats }, { rows: allocs }, { rows: pend }] = await Promise.all([
    run(`SELECT id, status::text AS status, is_active FROM seats WHERE id = ANY($1::uuid[])`, [opts.seatIds]),
    run(
      `SELECT sa.id AS allocation_id, sa.seat_id, sa.membership_id, sa.member_id, sa.start_date::text, sa.end_date::text,
              st.id AS shift_id, st.name AS shift_name,
              to_char(st.start_time,'HH24:MI') AS start_time, to_char(st.end_time,'HH24:MI') AS end_time,
              m.full_name AS student_name, ms.agreed_fee::float AS agreed_fee
       FROM seat_allocations sa
       JOIN shift_templates st ON st.id = sa.shift_template_id
       LEFT JOIN members m ON m.id = sa.member_id
       LEFT JOIN memberships ms ON ms.id = sa.membership_id
       WHERE sa.seat_id = ANY($1::uuid[]) AND sa.is_active
         AND sa.start_date <= $3::date AND sa.end_date >= $2::date`,
      [opts.seatIds, opts.from, opts.to]
    ),
    run(
      `SELECT br.id, br.seat_id, to_char(st.start_time,'HH24:MI') AS start_time, to_char(st.end_time,'HH24:MI') AS end_time
       FROM booking_requests br JOIN shift_templates st ON st.id = br.shift_id
       WHERE br.seat_id = ANY($1::uuid[]) AND br.status = 'pending'`,
      [opts.seatIds]
    ),
  ]);

  for (const s of seats) {
    const held = target ? allocs.find((a: any) => a.seat_id === s.id && shiftsOverlap(a, target)) : undefined;
    const pending = target ? pend.find((p: any) => p.seat_id === s.id && shiftsOverlap(p, target)) : undefined;
    let status: SeatShiftStatus = 'available';
    if (!s.is_active || s.status === 'blocked') status = 'blocked';
    else if (s.status === 'maintenance') status = 'maintenance';
    else if (held) status = 'occupied';
    else if (s.status === 'reserved' || pending) status = 'reserved';
    out.set(s.id, {
      seat_id: s.id,
      status,
      allocation: held ? {
        allocation_id: held.allocation_id, membership_id: held.membership_id, member_id: held.member_id,
        student_name: held.student_name, shift_id: held.shift_id, shift_name: held.shift_name,
        start_date: held.start_date, end_date: held.end_date, agreed_fee: held.agreed_fee,
      } : null,
      pending_booking_id: pending?.id ?? null,
    });
  }
  return out;
}

/** Single-seat form of seatStatusesForShift. */
export async function seatStatusForShift(
  db: Queryable | null,
  opts: { seatId: string; shiftId: string; from: string; to: string }
): Promise<SeatShiftInfo> {
  const map = await seatStatusesForShift(db, { seatIds: [opts.seatId], shiftId: opts.shiftId, from: opts.from, to: opts.to });
  return map.get(opts.seatId) ?? { seat_id: opts.seatId, status: 'blocked', allocation: null, pending_booking_id: null };
}
