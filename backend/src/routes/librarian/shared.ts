import { PoolClient } from 'pg';
import { query } from '../../db/pool';
import { AppError } from '../../utils/errors';
import { istNow } from '../../utils/time';
import { deliverDueAnnouncements as deliverAll } from '../../utils/announcements';

export type Db = Pick<PoolClient, 'query'>;
export const run = (db: Db | null, text: string, params: any[] = []) => (db ? db.query(text, params) : query(text, params));
export const num = (v: any) => (v == null ? 0 : Number(v));
export const money = (v: any) => Math.round(num(v) * 100) / 100;

/** Memberships ending within this many days are shown as "expiring". */
export const EXPIRING_DAYS = 7;

/** Next human-readable number like BR-000042 for `col` in `table`, serialised by an advisory lock. */
export async function nextNumber(db: Db, table: string, col: string, prefix: string) {
  await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`seq:${table}.${col}`]);
  const { rows } = await db.query(
    `SELECT COALESCE(MAX(substring(${col} FROM $1)::int), 0) + 1 AS n FROM ${table} WHERE ${col} ~ $2`,
    [`^${prefix}-([0-9]+)$`, `^${prefix}-[0-9]+$`]
  );
  return `${prefix}-${String(rows[0].n).padStart(6, '0')}`;
}

export const ORG_SETTING_DEFAULTS = {
  attendance: { gps_verification: true, default_radius_m: 150, checkin_window_minutes: 30, allow_manual: true },
  rules: { membership: '', renewal: '', cancellation: '', payment_adjustment: '' },
};

export async function orgSettings(orgId: string) {
  const { rows } = await query('SELECT settings FROM organizations WHERE id=$1', [orgId]);
  const s = rows[0]?.settings ?? {};
  return {
    ...s,
    attendance: { ...ORG_SETTING_DEFAULTS.attendance, ...(s.attendance ?? {}) },
    rules: { ...ORG_SETTING_DEFAULTS.rules, ...(s.rules ?? {}) },
  };
}

/** Paid amount net of refunds for each fee record, as SQL usable in a lateral join. */
export const FEE_PAID_SQL = `
  COALESCE((SELECT SUM(CASE WHEN pt.transaction_type = 'refund' THEN -pt.amount ELSE pt.amount - COALESCE(pt.discount_amount,0) END)
            FROM payment_transactions pt WHERE pt.fee_record_id = fr.id AND pt.status = 'completed'), 0)`;

export function paymentStatus(due: number, paid: number): 'paid' | 'partial' | 'pending' {
  if (due <= 0 || paid >= due - 0.009) return 'paid';
  return paid > 0 ? 'partial' : 'pending';
}

/** Fee totals for a membership (or member when membershipId is null). */
export async function feeTotals(db: Db | null, where: { membershipId?: string; memberId?: string }) {
  const params: any[] = [];
  let cond = '';
  if (where.membershipId) { params.push(where.membershipId); cond = `fr.membership_id = $${params.length}`; }
  else { params.push(where.memberId); cond = `fr.member_id = $${params.length}`; }
  const { rows } = await run(db,
    `SELECT COALESCE(SUM(fr.amount_due),0)::float AS total, COALESCE(SUM(${FEE_PAID_SQL}),0)::float AS paid,
            (SELECT MAX(pt.payment_date) FROM payment_transactions pt JOIN fee_records f2 ON f2.id = pt.fee_record_id
              WHERE ${cond.replace('fr.', 'f2.')} AND pt.status='completed' AND pt.transaction_type <> 'refund') AS last_payment_date
     FROM fee_records fr WHERE ${cond}`, params);
  const total = money(rows[0]?.total), paid = money(rows[0]?.paid);
  return { total_fee: total, amount_paid: paid, remaining: money(Math.max(0, total - paid)), payment_status: paymentStatus(total, paid), last_payment_date: rows[0]?.last_payment_date ?? null };
}

/** Status shown to people: suspended/cancelled/pending as stored; active ones become expiring/expired by date. */
export function displayStatus(status: string, endDate: string | null, today = istNow().date) {
  if (status !== 'active' || !endDate) return status;
  if (endDate < today) return 'expired';
  const days = Math.round((Date.parse(endDate) - Date.parse(today)) / 86400000);
  return days <= EXPIRING_DAYS ? 'expiring' : 'active';
}

export const MEMBERSHIP_DISPLAY_SQL = (alias = 'ms') => `
  CASE WHEN ${alias}.status::text <> 'active' THEN ${alias}.status::text
       WHEN ${alias}.end_date < CURRENT_DATE THEN 'expired'
       WHEN ${alias}.end_date <= CURRENT_DATE + ${EXPIRING_DAYS} THEN 'expiring'
       ELSE 'active' END`;

export function requireText(v: any, field: string, min = 1, max = 2000): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min || s.length > max) throw new AppError(`${field} is required${min > 1 ? ` (min ${min} characters)` : ''}`, 400, 'VALIDATION_ERROR');
  return s;
}

export function optText(v: any, max = 2000): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (s.length > max) throw new AppError(`Text is too long (max ${max})`, 400, 'VALIDATION_ERROR');
  return s || null;
}

export function isoDate(v: any, field: string): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
    throw new AppError(`${field} must be a date (YYYY-MM-DD)`, 400, 'VALIDATION_ERROR');
  }
  return v;
}

export function positiveAmount(v: any, field = 'Amount'): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new AppError(`${field} must be greater than 0`, 400, 'VALIDATION_ERROR');
  return Math.round(n * 100) / 100;
}

export const EXPENSE_CATEGORIES = ['electricity', 'internet', 'rent', 'staff_salary', 'cleaning', 'furniture', 'maintenance', 'repair', 'other'];
export const COMPLAINT_CATEGORIES = ['electricity', 'wifi', 'seat_chair', 'cleaning', 'noise', 'water', 'washroom', 'staff_behaviour', 'other'];
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

/** Delivery of due/scheduled announcements is shared with owner/founder announcements (B1's helper). */
export async function deliverDueAnnouncements(_orgId?: string) {
  await deliverAll();
}

/** Delivery stats for announcements: delivered / read counts. */
export async function announcementStats(ids: string[]) {
  if (!ids.length) return new Map<string, { delivered: number; read: number }>();
  const { rows } = await query(
    `SELECT announcement_id::text AS id, COUNT(*)::int AS delivered, COUNT(*) FILTER (WHERE is_read)::int AS read
     FROM notifications WHERE announcement_id = ANY($1::uuid[]) GROUP BY 1`, [ids]);
  return new Map(rows.map(r => [r.id as string, { delivered: r.delivered, read: r.read }]));
}

/** In-app notification for a student (by profile) and/or member. */
export async function notifyStudent(db: Db | null, n: { orgId: string; profileId: string | null; memberId: string | null; title: string; body: string; kind: string; data?: object; type?: string }) {
  return run(db,
    `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via)
     VALUES ($1,$2,$3,$4,$5,$6,$7,ARRAY['in_app'])`,
    [n.orgId, n.profileId, n.memberId, n.type ?? 'system', n.title, n.body, JSON.stringify({ kind: n.kind, ...(n.data ?? {}) })]);
}

/** Notify every active librarian of a library (in-app). */
export async function notifyLibrarians(db: Db | null, orgId: string, libraryId: string, title: string, body: string, data: object) {
  return run(db,
    `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via)
     SELECT $1, s.profile_id, NULL, 'system', $3, $4, $5, ARRAY['in_app']
     FROM staff_members s WHERE s.library_id=$2 AND s.is_active AND s.profile_id IS NOT NULL`,
    [orgId, libraryId, title, body, JSON.stringify(data)]);
}

/** Notify the organization's owners (in-app). */
export async function notifyOwners(db: Db | null, orgId: string, title: string, body: string, data: object) {
  return run(db,
    `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via)
     SELECT $1, p.id, NULL, 'system', $2, $3, $4, ARRAY['in_app']
     FROM profiles p WHERE p.organization_id=$1 AND p.role IN ('library_owner','library_admin') AND p.is_active`,
    [orgId, title, body, JSON.stringify(data)]);
}
