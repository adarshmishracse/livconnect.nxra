import { Request } from 'express';
import { query } from '../../db/pool';
import { NotFoundError } from '../../utils/errors';
import { istNow, addDays } from '../../utils/time';

export const orgOf = (req: Request) => req.user!.organization_id!;
export const todayIST = () => istNow().date;

/** Days ahead that count as "expiring soon" on dashboards and filters. */
export const EXPIRING_DAYS = 7;

/** Net money actually collected per payment row: completed payments add, refunds subtract. */
export const COLLECTED = `CASE WHEN pt.transaction_type = 'refund' THEN -pt.amount ELSE pt.net_amount END`;

/** fee_records with paid / balance (completed payments minus refunds). Alias: fr. */
export const FEE_BALANCES = `
  SELECT fr.*, COALESCE(p.paid, 0)::float AS paid, GREATEST(fr.amount_due - COALESCE(p.paid, 0), 0)::float AS balance
  FROM fee_records fr
  LEFT JOIN (
    SELECT fee_record_id, SUM(CASE WHEN transaction_type = 'refund' THEN -amount ELSE net_amount END) AS paid
    FROM payment_transactions WHERE status = 'completed' AND fee_record_id IS NOT NULL GROUP BY fee_record_id
  ) p ON p.fee_record_id = fr.id`;

/**
 * Display status for a membership row (alias ms). expired/expiring are date-derived; suspended,
 * cancelled and pending come from the stored status.
 */
export const MEMBERSHIP_STATUS = (today = '$TODAY') => `
  CASE
    WHEN ms.id IS NULL THEN 'none'
    WHEN ms.status::text IN ('cancelled','suspended','pending','paused') THEN ms.status::text
    WHEN ms.status::text = 'expired' OR ms.end_date < ${today}::date THEN 'expired'
    WHEN ms.end_date <= ${today}::date + ${EXPIRING_DAYS} THEN 'expiring'
    ELSE 'active'
  END`;

export function paymentStatus(totalDue: number, paid: number): 'paid' | 'partial' | 'pending' | 'none' {
  if (totalDue <= 0) return 'none';
  if (paid <= 0) return 'pending';
  if (paid + 0.009 < totalDue) return 'partial';
  return 'paid';
}

export async function ownLibrary(req: Request, libraryId: string) {
  const { rows } = await query(
    `SELECT l.*, (SELECT b.id FROM library_branches b WHERE b.library_id = l.id ORDER BY b.is_main_branch DESC, b.created_at LIMIT 1) AS branch_id
     FROM libraries l WHERE l.id = $1 AND l.organization_id = $2`,
    [libraryId, orgOf(req)]
  );
  if (!rows[0]) throw new NotFoundError('Library');
  return rows[0];
}

/** Validated date range from ?from=&to= (defaults: current month in IST). */
export function dateRange(q: any): { from: string; to: string } {
  const today = todayIST();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const from = typeof q.from === 'string' && iso.test(q.from) ? q.from : `${today.slice(0, 7)}-01`;
  const to = typeof q.to === 'string' && iso.test(q.to) ? q.to : today;
  return from <= to ? { from, to } : { from: to, to: from };
}

export const monthStart = () => `${todayIST().slice(0, 7)}-01`;
export { addDays };

export const optUuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
