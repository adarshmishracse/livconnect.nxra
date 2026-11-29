import { Request } from 'express';
import { PoolClient } from 'pg';
import { query } from '../../db/pool';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { manageableLibraryIds, resolveManagedLibrary, LibraryContext } from '../../utils/access';
import { resolvePrice } from '../../utils/pricing';
import { addDays, istNow } from '../../utils/time';
import { Db, nextNumber, notifyStudent } from './shared';

/** Library ids this librarian may act on (cached on the request). */
export async function myLibraryIds(req: Request): Promise<string[]> {
  const cached = (req as any)._libIds as string[] | undefined;
  if (cached) return cached;
  const ids = await manageableLibraryIds(req.user!);
  (req as any)._libIds = ids;
  return ids;
}

/** The library a request acts on: `library_id` from query/body, else the librarian's first library. */
export function libraryFor(req: Request): Promise<LibraryContext> {
  return resolveManagedLibrary(req.user!, (req.query.library_id as string) || req.body?.library_id);
}

/** Loads a row by id and 404s unless its library is one this librarian manages. */
export async function ownedRow<T = any>(req: Request, table: string, id: string, label: string): Promise<T> {
  const ids = await myLibraryIds(req);
  const { rows } = await query(`SELECT * FROM ${table} WHERE id=$1 AND library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError(label);
  return rows[0] as T;
}

/** Member row of one of my libraries (members carry library_id). */
export async function myMember(req: Request, memberId: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(
    `SELECT m.*, p.student_code, p.avatar_url AS profile_photo FROM members m LEFT JOIN profiles p ON p.id = m.profile_id
     WHERE m.id=$1 AND m.library_id = ANY($2::uuid[]) AND m.deleted_at IS NULL`, [memberId, ids]);
  if (!rows[0]) throw new NotFoundError('Student');
  return rows[0];
}

/** Agreed price from the owner's pricing rules — never from the client. */
export async function quotePrice(db: Db, args: { seatId: string | null; shiftId: string; planId: string; date: string; renewal?: boolean }): Promise<number> {
  const r: any = await resolvePrice(db as any, { seatId: args.seatId, shiftId: args.shiftId, planId: args.planId, date: args.date, renewal: !!args.renewal } as any);
  const v = typeof r === 'number' ? r : (r?.price ?? r?.final_price ?? r?.amount);
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new AppError('No price is configured for this seat, shift and plan. Ask the owner to set pricing.', 400, 'PRICE_MISSING');
  return Math.round(n * 100) / 100;
}

/** Throws 409 unless the seat can be allocated in this shift for [from, to]. Call inside the advisory lock. */
export async function assertSeatFree(db: Db, seatId: string, shiftId: string, from: string, to: string, ignoreMembershipId?: string | null) {
  const { rows: seat } = await db.query('SELECT id, seat_number, status::text AS status, is_active FROM seats WHERE id=$1', [seatId]);
  if (!seat[0] || !seat[0].is_active) throw new NotFoundError('Seat');
  if (['blocked', 'maintenance'].includes(seat[0].status)) throw new ConflictError(`Seat ${seat[0].seat_number} is ${seat[0].status === 'maintenance' ? 'under maintenance' : 'blocked'}`);
  const { rows: clash } = await db.query(
    `SELECT 1 FROM seat_allocations WHERE seat_id=$1 AND shift_template_id=$2 AND is_active
       AND start_date <= $4 AND end_date >= $3 AND ($5::uuid IS NULL OR membership_id <> $5) LIMIT 1`,
    [seatId, shiftId, from, to, ignoreMembershipId ?? null]);
  if (clash[0]) throw new ConflictError(`Seat ${seat[0].seat_number} is already taken in this shift for those dates`);
  return seat[0] as { id: string; seat_number: string };
}

export const lockSeatShift = (db: Db, seatId: string, shiftId: string) =>
  db.query(`SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))`, [seatId, shiftId]);

/** Finds (or creates) the student's member row for a library, linked to their profile. */
export async function ensureMember(db: PoolClient, args: { profileId: string; libraryId: string; branchId: string; orgId: string }) {
  const { rows: existing } = await db.query(
    `SELECT * FROM members WHERE profile_id=$1 AND library_id=$2 AND deleted_at IS NULL ORDER BY created_at LIMIT 1`, [args.profileId, args.libraryId]);
  if (existing[0]) {
    if (existing[0].status !== 'active') await db.query(`UPDATE members SET status='active', updated_at=NOW() WHERE id=$1`, [existing[0].id]);
    return existing[0];
  }
  const { rows: p } = await db.query('SELECT full_name, phone, email, avatar_url, student_code, date_of_birth, emergency_contact_name, emergency_contact_phone FROM profiles WHERE id=$1', [args.profileId]);
  if (!p[0]) throw new NotFoundError('Student');
  // members.membership_number is globally unique; reuse the student's code when free, else suffix it.
  await db.query(`SELECT pg_advisory_xact_lock(hashtext('members.membership_number'))`);
  let number: string = p[0].student_code || (await nextNumber(db, 'members', 'membership_number', 'STU'));
  const { rows: taken } = await db.query('SELECT 1 FROM members WHERE membership_number=$1', [number]);
  if (taken[0]) {
    const { rows: c } = await db.query('SELECT COUNT(*)::int AS n FROM members WHERE membership_number LIKE $1', [`${number}-%`]);
    number = `${number}-${c[0].n + 2}`;
  }
  const { rows } = await db.query(
    `INSERT INTO members (profile_id, organization_id, library_id, branch_id, membership_number, full_name, email, phone, avatar_url,
       date_of_birth, emergency_contact_name, emergency_contact_phone, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active') RETURNING *`,
    [args.profileId, args.orgId, args.libraryId, args.branchId, number, p[0].full_name, p[0].email, p[0].phone ?? '0000000000', p[0].avatar_url,
      p[0].date_of_birth, p[0].emergency_contact_name, p[0].emergency_contact_phone]);
  return rows[0];
}

export interface AllocateArgs {
  orgId: string; libraryId: string; branchId: string;
  profileId: string | null; memberId?: string | null;
  seatId: string; shiftId: string; planId: string; durationDays: number;
  price: number; startDate?: string; bookingId?: string | null;
  previousMembershipId?: string | null; actorId: string;
}

/**
 * Steps D1–D7 of a booking approval inside the caller's transaction: lock seat+shift, re-check availability,
 * create membership (agreed fee saved, never recomputed), seat allocation, fee record and the student notification.
 */
export async function allocateMembership(db: PoolClient, a: AllocateArgs) {
  const start = a.startDate ?? istNow().date;
  const end = addDays(start, Math.max(1, a.durationDays) - 1);
  await lockSeatShift(db, a.seatId, a.shiftId);
  const seat = await assertSeatFree(db, a.seatId, a.shiftId, start, end);

  const { rows: shift } = await db.query('SELECT id, name, capacity, is_active FROM shift_templates WHERE id=$1', [a.shiftId]);
  if (!shift[0] || !shift[0].is_active) throw new ConflictError('This shift is not active');
  if (shift[0].capacity > 0) {
    const { rows: used } = await db.query(
      `SELECT COUNT(*)::int AS n FROM seat_allocations WHERE shift_template_id=$1 AND is_active AND start_date <= $3 AND end_date >= $2`,
      [a.shiftId, start, end]);
    if (used[0].n >= shift[0].capacity) throw new ConflictError(`${shift[0].name} is full`);
  }

  let member: any;
  if (a.memberId) {
    const { rows } = await db.query('SELECT * FROM members WHERE id=$1', [a.memberId]);
    member = rows[0];
    if (!member) throw new NotFoundError('Student');
  } else {
    if (!a.profileId) throw new AppError('Student is required', 400, 'VALIDATION_ERROR');
    member = await ensureMember(db, { profileId: a.profileId, libraryId: a.libraryId, branchId: a.branchId, orgId: a.orgId });
  }

  const { rows: prev } = a.previousMembershipId
    ? await db.query('SELECT renewal_count FROM memberships WHERE id=$1', [a.previousMembershipId])
    : { rows: [] as any[] };
  const { rows: ms } = await db.query(
    `INSERT INTO memberships (member_id, plan_id, shift_template_id, seat_id, organization_id, branch_id, start_date, end_date,
       fee_amount, discount_amount, agreed_fee, status, booking_request_id, previous_membership_id,
       renewal_count, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$9,'active',$10,$11,$12,$13) RETURNING *`,
    [member.id, a.planId, a.shiftId, a.seatId, a.orgId, a.branchId, start, end, a.price, a.bookingId ?? null,
      a.previousMembershipId ?? null, prev[0] ? Number(prev[0].renewal_count ?? 0) + 1 : 0, a.actorId]);
  const membership = ms[0];

  await db.query(
    `INSERT INTO seat_allocations (membership_id, seat_id, shift_template_id, member_id, organization_id, branch_id, start_date, end_date, allocated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [membership.id, a.seatId, a.shiftId, member.id, a.orgId, a.branchId, start, end, a.actorId]);

  const { rows: plan } = await db.query('SELECT name FROM membership_plans WHERE id=$1', [a.planId]);
  const { rows: fee } = await db.query(
    `INSERT INTO fee_records (organization_id, library_id, membership_id, member_id, description, amount_due, due_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [a.orgId, a.libraryId, membership.id, member.id, `${plan[0]?.name ?? 'Membership'} · ${shift[0].name} · Seat ${seat.seat_number}`, a.price, start]);

  await notifyStudent(db, {
    orgId: a.orgId, profileId: member.profile_id, memberId: member.id, kind: a.previousMembershipId ? 'renewal_confirmed' : 'booking_approved',
    title: a.previousMembershipId ? 'Renewal confirmed' : 'Booking approved',
    body: `Seat ${seat.seat_number}, ${shift[0].name}, ${start} to ${end}. Fee ₹${a.price} — please pay at the library.`,
    data: { membership_id: membership.id, booking_id: a.bookingId ?? null },
  });

  return { membership, member, fee_record: fee[0], seat_number: seat.seat_number, start_date: start, end_date: end };
}
