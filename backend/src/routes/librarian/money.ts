import { Router, Request, Response, NextFunction } from 'express';
import { query, withTransaction } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { istNow } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { sendExport } from '../../reports/export';
import { libraryFor, myLibraryIds, myMember } from './core';
import {
  EXPENSE_CATEGORIES, FEE_PAID_SQL, isoDate, money, notifyOwners, notifyStudent, optText, paymentStatus, positiveAmount, requireText,
} from './shared';

const router = Router();
const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

const METHODS = ['cash', 'upi', 'bank_transfer', 'card', 'other'];
const NET_SQL = `CASE WHEN pt.transaction_type='refund' THEN -pt.amount ELSE pt.amount - COALESCE(pt.discount_amount,0) END`;

/** Fee records of a member with paid/remaining. */
async function memberFees(memberId: string) {
  const { rows } = await query(
    `SELECT fr.id, fr.description, fr.amount_due::float AS total, ${FEE_PAID_SQL}::float AS paid, fr.due_date, fr.membership_id,
            ms.membership_no, ms.start_date, ms.end_date
     FROM fee_records fr LEFT JOIN memberships ms ON ms.id=fr.membership_id WHERE fr.member_id=$1 ORDER BY fr.created_at DESC`, [memberId]);
  return rows.map(r => {
    const total = money(r.total), paid = money(r.paid);
    return { ...r, total, paid, remaining: money(Math.max(0, total - paid)), status: paymentStatus(total, paid) };
  });
}

// ── L9 Payment collection ────────────────────────────────────────────────
router.get('/payments/lookup', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return sendSuccess(res, []);
  const { rows } = await query(
    `SELECT DISTINCT m.id, m.full_name AS name, COALESCE(p.student_code, m.membership_number) AS student_id, m.phone AS mobile, p.avatar_url AS photo
     FROM members m LEFT JOIN profiles p ON p.id=m.profile_id
     LEFT JOIN booking_requests b ON b.profile_id=m.profile_id AND b.library_id=m.library_id
     WHERE m.library_id=$1 AND m.deleted_at IS NULL
       AND (m.full_name ILIKE '%' || $2 || '%' OR m.phone LIKE '%' || $2 || '%' OR m.membership_number ILIKE '%' || $2 || '%'
            OR p.student_code ILIKE '%' || $2 || '%' OR b.request_no ILIKE '%' || $2 || '%')
     ORDER BY m.full_name LIMIT 20`, [lib.id, q]);
  const out = [];
  for (const r of rows) {
    const fees = await memberFees(r.id);
    out.push({
      ...r, fee_records: fees,
      total_fee: money(fees.reduce((s, f) => s + f.total, 0)), previously_paid: money(fees.reduce((s, f) => s + f.paid, 0)),
      remaining: money(fees.reduce((s, f) => s + f.remaining, 0)),
    });
  }
  sendSuccess(res, out);
}));

router.get('/students/:id/fees', wrap(async (req, res) => {
  const m = await myMember(req, req.params.id!);
  const fees = await memberFees(m.id);
  sendSuccess(res, { member_id: m.id, name: m.full_name, fee_records: fees, total_fee: money(fees.reduce((s, f) => s + f.total, 0)),
    previously_paid: money(fees.reduce((s, f) => s + f.paid, 0)), remaining: money(fees.reduce((s, f) => s + f.remaining, 0)) });
}));

/** payment_date (YYYY-MM-DD, IST) -> timestamptz: now for today, noon IST for past days. */
const paymentTimestamp = (date: string) => (date === istNow().date ? new Date().toISOString() : `${date}T12:00:00+05:30`);

router.post('/payments', wrap(async (req, res) => {
  const b = req.body ?? {};
  const m = await myMember(req, b.member_id);
  const amount = positiveAmount(b.amount, 'Amount received');
  const method = String(b.method ?? b.payment_method ?? '').toLowerCase();
  if (!METHODS.includes(method)) throw new AppError(`Payment method must be one of: ${METHODS.join(', ')}`, 400, 'VALIDATION_ERROR');
  const date = b.payment_date ? isoDate(b.payment_date, 'Payment date') : istNow().date;
  if (date > istNow().date) throw new AppError('Payment date cannot be in the future', 400, 'VALIDATION_ERROR');
  const reference = optText(b.reference ?? b.transaction_reference, 120);
  const remarks = optText(b.remarks, 500);
  if (!b.fee_record_id) throw new AppError('Select the fee record this payment is for', 400, 'VALIDATION_ERROR');

  const out = await withTransaction(async (db) => {
    const { rows: fr } = await db.query(`SELECT * FROM fee_records WHERE id=$1 AND member_id=$2 FOR UPDATE`, [b.fee_record_id, m.id]);
    if (!fr[0]) throw new NotFoundError('Fee record');
    const { rows: paidRows } = await db.query(`SELECT ${FEE_PAID_SQL.replace(/fr\.id/g, '$1')}::float AS paid`, [fr[0].id]);
    const due = money(fr[0].amount_due), paidBefore = money(paidRows[0].paid);
    const remainingBefore = money(Math.max(0, due - paidBefore));
    if (remainingBefore <= 0) throw new ConflictError('This fee is already fully paid');
    if (amount > remainingBefore + 0.001) throw new AppError(`Amount is more than the outstanding ₹${remainingBefore}`, 400, 'VALIDATION_ERROR');
    const { rows: pt } = await db.query(
      `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount,
         payment_method, status, reference_number, receipt_number, payment_date, notes, remarks, collected_by, fee_record_id)
       VALUES ($1,$2,$3,$4,'membership_fee',$5,0,$6::payment_method,'completed',$7,'RCP-' || lpad(nextval('receipt_no_seq')::text, 6, '0'),$8,$9,$9,$10,$11)
       RETURNING *`,
      [m.id, fr[0].membership_id, m.organization_id, m.branch_id, amount, method, reference, paymentTimestamp(date), remarks, req.user!.id, fr[0].id]);
    const remaining = money(Math.max(0, remainingBefore - amount));
    const status = paymentStatus(due, money(paidBefore + amount));
    await notifyStudent(db, { orgId: m.organization_id, profileId: m.profile_id, memberId: m.id, kind: 'payment_recorded', type: 'payment',
      title: 'Payment received', body: `₹${amount} received (${pt[0].receipt_number}). ${remaining > 0 ? `Remaining ₹${remaining}.` : 'Fully paid — thank you!'}`,
      data: { payment_id: pt[0].id, receipt_number: pt[0].receipt_number } });
    await logActivity(db, { action: 'payment.record', resourceType: 'payment', resourceId: pt[0].id, libraryId: m.library_id,
      newValues: { member_id: m.id, fee_record_id: fr[0].id, amount, method, receipt_number: pt[0].receipt_number } }, req);
    return { payment: pt[0], remaining, status, due, paid: money(paidBefore + amount) };
  });
  sendSuccess(res, {
    id: out.payment.id, receipt_number: out.payment.receipt_number, amount, payment_method: method, payment_date: out.payment.payment_date,
    total_fee: out.due, amount_paid: out.paid, remaining: out.remaining, payment_status: out.status,
  }, 'Payment recorded', 201);
}));

router.post('/payments/:id/refund', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const amount = positiveAmount(req.body?.amount, 'Refund amount');
  const reason = requireText(req.body?.reason, 'Reason', 3, 500);
  const out = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `SELECT pt.*, m.library_id, m.profile_id FROM payment_transactions pt JOIN members m ON m.id=pt.member_id
       WHERE pt.id=$1 AND m.library_id = ANY($2::uuid[]) FOR UPDATE OF pt`, [req.params.id, ids]);
    const p = rows[0];
    if (!p) throw new NotFoundError('Payment');
    if (p.transaction_type === 'refund' || p.status !== 'completed') throw new ConflictError('Only completed payments can be refunded');
    const { rows: done } = await db.query(
      `SELECT COALESCE(SUM(amount),0)::float AS refunded FROM payment_transactions WHERE transaction_type='refund' AND status='completed' AND gateway_response->>'refund_of' = $1`, [p.id]);
    const refundable = money(Number(p.amount) - Number(p.discount_amount ?? 0) - done[0].refunded);
    if (amount > refundable + 0.001) throw new AppError(`At most ₹${refundable} can be refunded for this payment`, 400, 'VALIDATION_ERROR');
    const { rows: r } = await db.query(
      `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount,
         payment_method, status, receipt_number, payment_date, notes, remarks, collected_by, fee_record_id, gateway_response)
       VALUES ($1,$2,$3,$4,'refund',$5,0,$6,'completed','RCP-' || lpad(nextval('receipt_no_seq')::text, 6, '0'),NOW(),$7,$7,$8,$9,$10) RETURNING *`,
      [p.member_id, p.membership_id, p.organization_id, p.branch_id, amount, p.payment_method, `Refund of ${p.receipt_number}: ${reason}`, req.user!.id,
        p.fee_record_id, JSON.stringify({ refund_of: p.id })]);
    await notifyStudent(db, { orgId: p.organization_id, profileId: p.profile_id, memberId: p.member_id, kind: 'refund', type: 'payment',
      title: 'Refund recorded', body: `₹${amount} refunded against ${p.receipt_number}.`, data: { payment_id: r[0].id } });
    await logActivity(db, { action: 'payment.refund', resourceType: 'payment', resourceId: r[0].id, libraryId: p.library_id,
      oldValues: { payment_id: p.id, refundable }, newValues: { amount, reason } }, req);
    return r[0];
  });
  sendSuccess(res, { id: out.id, receipt_number: out.receipt_number, amount, refund_of: req.params.id }, 'Refund recorded', 201);
}));

// ── L10 Payment history & L11 revenue ────────────────────────────────────
function paymentFilters(req: Request, branchId: string) {
  const q = req.query as Record<string, string | undefined>;
  const params: any[] = [branchId];
  const where = ['pt.branch_id = $1', `pt.status = 'completed'`];
  const add = (sql: string, v: any) => { params.push(v); where.push(sql.replace(/\?/g, `$${params.length}`)); };
  if (q.from) add(`(pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= ?::date`, isoDate(q.from, 'from'));
  if (q.to) add(`(pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date <= ?::date`, isoDate(q.to, 'to'));
  if (q.student) add(`(m.full_name ILIKE '%' || ? || '%' OR m.membership_number ILIKE '%' || ? || '%' OR p.student_code ILIKE '%' || ? || '%')`, q.student);
  if (q.member_id) add('pt.member_id = ?', q.member_id);
  if (q.shift_id) add('ms.shift_template_id = ?', q.shift_id);
  if (q.method || q.payment_method) add('pt.payment_method::text = ?', q.method ?? q.payment_method);
  if (q.type === 'refund') where.push(`pt.transaction_type = 'refund'`);
  if (q.type === 'payment') where.push(`pt.transaction_type <> 'refund'`);
  if (q.payment_status) {
    add(`(SELECT CASE WHEN fr.amount_due <= ${FEE_PAID_SQL} + 0.009 THEN 'paid' WHEN ${FEE_PAID_SQL} > 0 THEN 'partial' ELSE 'pending' END
          FROM fee_records fr WHERE fr.id = pt.fee_record_id) = ?`, q.payment_status);
  }
  return { where: where.join(' AND '), params };
}

const PAYMENT_LIST_SQL = (where: string) => `
  SELECT pt.id, pt.receipt_number, pt.payment_date, (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date AS date, pt.amount::float AS amount,
         pt.payment_method::text AS payment_method, pt.transaction_type, pt.reference_number, pt.remarks,
         m.id AS member_id, m.full_name AS student_name, COALESCE(p.student_code, m.membership_number) AS student_id,
         s.seat_number AS seat, sh.name AS shift, ms.membership_no, pr.full_name AS recorded_by
  FROM payment_transactions pt JOIN members m ON m.id=pt.member_id LEFT JOIN profiles p ON p.id=m.profile_id
  LEFT JOIN memberships ms ON ms.id=pt.membership_id LEFT JOIN seats s ON s.id=ms.seat_id LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id
  LEFT JOIN profiles pr ON pr.id=pt.collected_by
  WHERE ${where} ORDER BY pt.payment_date DESC LIMIT 1000`;

async function paymentList(req: Request, res: Response) {
  const lib = await libraryFor(req);
  const { where, params } = paymentFilters(req, lib.branch_id);
  const { rows } = await query(PAYMENT_LIST_SQL(where), params);
  const total = money(rows.reduce((s, r) => s + (r.transaction_type === 'refund' ? -r.amount : r.amount), 0));
  const format = req.query.format as string | undefined;
  if (format === 'xlsx' || format === 'pdf') {
    return sendExport(res, {
      title: `Collections — ${lib.name}`,
      columns: [
        { key: 'date', label: 'Date', type: 'date' }, { key: 'receipt_number', label: 'Receipt' }, { key: 'student_name', label: 'Student' },
        { key: 'seat', label: 'Seat' }, { key: 'shift', label: 'Shift' }, { key: 'amount', label: 'Amount', type: 'money' },
        { key: 'payment_method', label: 'Method' }, { key: 'transaction_type', label: 'Type' }, { key: 'recorded_by', label: 'Recorded by' },
      ],
      rows, totals: { student_name: `${rows.length} records`, amount: total }, format,
    } as any);
  }
  sendSuccess(res, { items: rows, total });
}
router.get('/payments', wrap(paymentList));
router.get('/revenue/payments', wrap(paymentList));

router.get('/revenue/summary', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const today = istNow().date;
  const { rows } = await query(
    `SELECT
       COALESCE(SUM(${NET_SQL}) FILTER (WHERE (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date = $2::date),0)::float AS today,
       COALESCE(SUM(${NET_SQL}) FILTER (WHERE (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= date_trunc('week', $2::date)::date),0)::float AS week,
       COALESCE(SUM(${NET_SQL}) FILTER (WHERE (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= date_trunc('month', $2::date)::date),0)::float AS month,
       COALESCE(SUM(${NET_SQL}) FILTER (WHERE (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date >= date_trunc('year', $2::date)::date),0)::float AS year,
       COALESCE(SUM(pt.amount) FILTER (WHERE pt.transaction_type='refund'),0)::float AS refunded
     FROM payment_transactions pt WHERE pt.branch_id=$1 AND pt.status='completed'`, [lib.branch_id, today]);
  const { rows: fees } = await query(
    `SELECT COALESCE(SUM(GREATEST(fr.amount_due - ${FEE_PAID_SQL},0)),0)::float AS pending,
            COUNT(*) FILTER (WHERE ${FEE_PAID_SQL} > 0 AND ${FEE_PAID_SQL} < fr.amount_due - 0.009)::int AS partial_count,
            COALESCE(SUM(${FEE_PAID_SQL}) FILTER (WHERE ${FEE_PAID_SQL} > 0 AND ${FEE_PAID_SQL} < fr.amount_due - 0.009),0)::float AS partial_amount
     FROM fee_records fr WHERE fr.library_id=$1`, [lib.id]);
  const r = rows[0], f = fees[0];
  sendSuccess(res, {
    today_collection: money(r.today), weekly_collection: money(r.week), monthly_collection: money(r.month), yearly_collection: money(r.year),
    pending_fees: money(f.pending), partial_payments: { count: f.partial_count, amount: money(f.partial_amount) }, refunded: money(r.refunded),
  });
}));

router.get('/revenue/charts', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const group = String(req.query.group ?? 'daily');
  const today = istNow().date;
  const from = req.query.from ? isoDate(req.query.from, 'from') : null;
  const to = req.query.to ? isoDate(req.query.to, 'to') : today;
  const dateExpr = `(pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date`;
  const base = `FROM payment_transactions pt LEFT JOIN memberships ms ON ms.id=pt.membership_id
                WHERE pt.branch_id=$1 AND pt.status='completed' AND ${dateExpr} BETWEEN $2::date AND $3::date`;
  let sql: string;
  let defaultFrom: string;
  switch (group) {
    case 'daily':
      defaultFrom = new Date(Date.parse(today) - 29 * 86400000).toISOString().slice(0, 10);
      sql = `SELECT to_char(d, 'YYYY-MM-DD') AS key, to_char(d, 'DD Mon') AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value
             FROM generate_series($2::date, $3::date, interval '1 day') d LEFT JOIN payment_transactions pt
               ON ${dateExpr} = d::date AND pt.branch_id=$1 AND pt.status='completed' GROUP BY d ORDER BY d`;
      break;
    case 'monthly':
      defaultFrom = new Date(Date.UTC(new Date(today).getUTCFullYear(), new Date(today).getUTCMonth() - 11, 1)).toISOString().slice(0, 10);
      sql = `SELECT to_char(d, 'YYYY-MM') AS key, to_char(d, 'Mon YY') AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value
             FROM generate_series(date_trunc('month', $2::date), date_trunc('month', $3::date), interval '1 month') d
             LEFT JOIN payment_transactions pt ON date_trunc('month', ${dateExpr}) = d AND pt.branch_id=$1 AND pt.status='completed'
             GROUP BY d ORDER BY d`;
      break;
    case 'method':
      defaultFrom = today.slice(0, 8) + '01';
      sql = `SELECT pt.payment_method::text AS key, initcap(replace(pt.payment_method::text,'_',' ')) AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value ${base} GROUP BY 1,2 ORDER BY 3 DESC`;
      break;
    case 'seat':
      defaultFrom = today.slice(0, 8) + '01';
      sql = `SELECT s.id::text AS key, COALESCE(s.seat_number,'—') AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value ${base.replace('WHERE', 'LEFT JOIN seats s ON s.id=ms.seat_id WHERE')} GROUP BY 1,2 ORDER BY 3 DESC LIMIT 30`;
      break;
    case 'shift':
      defaultFrom = today.slice(0, 8) + '01';
      sql = `SELECT sh.id::text AS key, COALESCE(sh.name,'—') AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value ${base.replace('WHERE', 'LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id WHERE')} GROUP BY 1,2 ORDER BY 3 DESC`;
      break;
    case 'plan': case 'membership':
      defaultFrom = today.slice(0, 8) + '01';
      sql = `SELECT mp.id::text AS key, COALESCE(mp.name,'—') AS label, COALESCE(SUM(${NET_SQL}),0)::float AS value ${base.replace('WHERE', 'LEFT JOIN membership_plans mp ON mp.id=ms.plan_id WHERE')} GROUP BY 1,2 ORDER BY 3 DESC`;
      break;
    default:
      throw new AppError('group must be daily, monthly, method, seat, shift or plan', 400, 'VALIDATION_ERROR');
  }
  const { rows } = await query(sql, [lib.branch_id, from ?? defaultFrom, to]);
  sendSuccess(res, { group, from: from ?? defaultFrom, to, points: rows.map(r => ({ key: r.key, label: r.label, value: money(r.value) })) });
}));

// ── L12 Expenses ─────────────────────────────────────────────────────────
const EXPENSE_COLS = `
  e.id, e.expense_no AS expense_id, e.expense_no, e.library_id, l.name AS library, e.title, e.category, e.amount::float AS amount,
  e.expense_date, e.description, e.bill_url, e.remarks, e.created_at AS submission_date, pr.full_name AS submitted_by,
  e.status AS approval_status, e.status, e.payment_status, e.owner_remarks, e.decided_at, e.paid_at`;
const EXPENSE_FROM = `FROM expenses e JOIN libraries l ON l.id=e.library_id LEFT JOIN profiles pr ON pr.id=COALESCE(e.submitted_by, e.created_by)`;

router.get('/expenses/summary', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const { rows } = await query(
    `SELECT COUNT(*)::int AS submitted_count, COALESCE(SUM(amount),0)::float AS submitted_amount,
            COUNT(*) FILTER (WHERE status='pending')::int AS pending_count, COALESCE(SUM(amount) FILTER (WHERE status='pending'),0)::float AS pending_amount,
            COUNT(*) FILTER (WHERE status='approved')::int AS approved_count, COALESCE(SUM(amount) FILTER (WHERE status='approved'),0)::float AS approved_amount,
            COUNT(*) FILTER (WHERE status='rejected')::int AS rejected_count, COALESCE(SUM(amount) FILTER (WHERE status='rejected'),0)::float AS rejected_amount,
            COUNT(*) FILTER (WHERE payment_status='paid')::int AS paid_count, COALESCE(SUM(amount) FILTER (WHERE payment_status='paid'),0)::float AS paid_amount
     FROM expenses WHERE library_id=$1`, [lib.id]);
  const r = rows[0];
  sendSuccess(res, {
    submitted: { count: r.submitted_count, amount: money(r.submitted_amount) }, pending: { count: r.pending_count, amount: money(r.pending_amount) },
    approved: { count: r.approved_count, amount: money(r.approved_amount) }, rejected: { count: r.rejected_count, amount: money(r.rejected_amount) },
    paid: { count: r.paid_count, amount: money(r.paid_amount) },
  });
}));

router.get('/expenses', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const params: any[] = [lib.id];
  let filter = '';
  if (req.query.status) { params.push(String(req.query.status)); filter += ` AND e.status=$${params.length}`; }
  if (req.query.payment_status) { params.push(String(req.query.payment_status)); filter += ` AND e.payment_status=$${params.length}`; }
  if (req.query.category) { params.push(String(req.query.category)); filter += ` AND e.category=$${params.length}`; }
  const { rows } = await query(`SELECT ${EXPENSE_COLS} ${EXPENSE_FROM} WHERE e.library_id=$1 ${filter} ORDER BY e.created_at DESC LIMIT 500`, params);
  sendSuccess(res, rows);
}));

router.get('/expenses/:id', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const { rows } = await query(`SELECT ${EXPENSE_COLS} ${EXPENSE_FROM} WHERE e.id=$1 AND e.library_id = ANY($2::uuid[])`, [req.params.id, ids]);
  if (!rows[0]) throw new NotFoundError('Expense');
  sendSuccess(res, rows[0]);
}));

function expenseFields(b: any, partial: boolean) {
  const out: Record<string, any> = {};
  if (!partial || b.title !== undefined) out.title = requireText(b.title, 'Expense title', 2, 160);
  if (!partial || b.category !== undefined) {
    const c = String(b.category ?? '').toLowerCase();
    if (!EXPENSE_CATEGORIES.includes(c)) throw new AppError(`Category must be one of: ${EXPENSE_CATEGORIES.join(', ')}`, 400, 'VALIDATION_ERROR');
    out.category = c;
  }
  if (!partial || b.amount !== undefined) out.amount = positiveAmount(b.amount);
  if (!partial || b.expense_date !== undefined) {
    out.expense_date = isoDate(b.expense_date ?? istNow().date, 'Expense date');
    if (out.expense_date > istNow().date) throw new AppError('Expense date cannot be in the future', 400, 'VALIDATION_ERROR');
  }
  if (b.description !== undefined) out.description = optText(b.description, 2000);
  if (b.bill_url !== undefined) out.bill_url = optText(b.bill_url, 500);
  if (b.remarks !== undefined) out.remarks = optText(b.remarks, 500);
  return out;
}

router.post('/expenses', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const f = expenseFields(req.body ?? {}, false);
  const { rows } = await query(
    `INSERT INTO expenses (organization_id, library_id, title, category, amount, expense_date, description, bill_url, remarks, note, created_by, submitted_by, status, payment_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,$10,'pending','unpaid') RETURNING id, expense_no`,
    [lib.organization_id, lib.id, f.title, f.category, f.amount, f.expense_date, f.description ?? null, f.bill_url ?? null, f.remarks ?? null, req.user!.id]);
  await notifyOwners(null, lib.organization_id, 'New expense submitted', `${f.title} — ₹${f.amount} (${lib.name})`, { kind: 'expense_submitted', expense_id: rows[0].id });
  await logActivity(req, { action: 'expense.submit', resourceType: 'expense', resourceId: rows[0].id, libraryId: lib.id, newValues: f });
  const { rows: out } = await query(`SELECT ${EXPENSE_COLS} ${EXPENSE_FROM} WHERE e.id=$1`, [rows[0].id]);
  sendSuccess(res, out[0], 'Expense submitted', 201);
}));

router.patch('/expenses/:id', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const { rows: ex } = await query(`SELECT * FROM expenses WHERE id=$1 AND library_id = ANY($2::uuid[])`, [req.params.id, ids]);
  const e = ex[0];
  if (!e) throw new NotFoundError('Expense');
  if (e.status !== 'pending') throw new ConflictError(`This expense is already ${e.status} and can no longer be edited`);
  const f = expenseFields(req.body ?? {}, true);
  const keys = Object.keys(f);
  if (!keys.length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  if (f.remarks !== undefined) { f.note = f.remarks; keys.push('note'); }
  await query(`UPDATE expenses SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')}, updated_at=NOW() WHERE id=$1 AND status='pending'`, [e.id, ...keys.map(k => f[k])]);
  await logActivity(req, { action: 'expense.update', resourceType: 'expense', resourceId: e.id, libraryId: e.library_id,
    oldValues: Object.fromEntries(Object.keys(f).map(k => [k, e[k]])), newValues: f });
  const { rows } = await query(`SELECT ${EXPENSE_COLS} ${EXPENSE_FROM} WHERE e.id=$1`, [e.id]);
  sendSuccess(res, rows[0]);
}));

export default router;
