import { Router, Request } from 'express';
import { z } from 'zod';
import { query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, NotFoundError } from '../../utils/errors';
import { logActivity } from '../../utils/audit';
import { resolvePrice } from '../../utils/pricing';
import { notify } from '../../utils/access';
import { sendExport } from '../../reports/export';
import { COLLECTED, FEE_BALANCES, addDays, dateRange, orgOf, ownLibrary, optUuid, todayIST } from './common';

const router = Router();

// ── Pricing rules (O7) ────────────────────────────────────────────────────
const ruleSchema = z.object({
  library_id: z.string().uuid(),
  floor_id: z.string().uuid().nullable().optional(),
  seat_id: z.string().uuid().nullable().optional(),
  seat_category: z.enum(['standard', 'premium', 'ac', 'cabin', 'window']).nullable().optional(),
  shift_id: z.string().uuid().nullable().optional(),
  plan_id: z.string().uuid(),
  price: z.coerce.number().positive().max(1000000),
  discount_pct: z.coerce.number().min(0).max(99).optional(),
  promo_label: z.string().trim().max(60).nullable().optional(),
  is_renewal: z.boolean().optional(),
  effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

/** Referenced floor/seat/shift/plan must all belong to the same library of the caller's org. */
async function checkRuleRefs(req: Request, b: Partial<z.infer<typeof ruleSchema>>, libraryId: string) {
  const checks: [string | null | undefined, string, string][] = [
    [b.floor_id, 'SELECT 1 FROM floors WHERE id = $1 AND library_id = $2', 'Floor'],
    [b.seat_id, 'SELECT 1 FROM seats s JOIN library_branches br ON br.id = s.branch_id WHERE s.id = $1 AND br.library_id = $2', 'Seat'],
    [b.shift_id, 'SELECT 1 FROM shift_templates st JOIN library_branches br ON br.id = st.branch_id WHERE st.id = $1 AND br.library_id = $2', 'Shift'],
    [b.plan_id, 'SELECT 1 FROM membership_plans WHERE id = $1 AND library_id = $2', 'Membership plan'],
  ];
  for (const [id, sql, name] of checks) {
    if (id) { const { rows } = await query(sql, [id, libraryId]); if (!rows[0]) throw new NotFoundError(name); }
  }
}

const RULE_SELECT = `
  SELECT r.id, r.library_id, l.name AS library_name, r.floor_id, f.name AS floor_name, r.seat_id, s.seat_number, r.seat_category,
         r.shift_id, st.name AS shift_name, r.plan_id, mp.name AS plan_name, mp.duration_days, r.price::float AS price,
         r.discount_pct::float AS discount_pct, round(r.price * (1 - r.discount_pct / 100), 2)::float AS final_price,
         r.promo_label, r.is_renewal, r.effective_from::text AS effective_from, r.effective_to::text AS effective_to, r.status, r.created_at,
         CASE WHEN r.seat_id IS NOT NULL THEN 'seat' WHEN r.seat_category IS NOT NULL THEN 'seat_category'
              WHEN r.floor_id IS NOT NULL THEN 'floor' ELSE 'library' END AS scope,
         (r.effective_from > CURRENT_DATE) AS is_future
  FROM pricing_rules r JOIN libraries l ON l.id = r.library_id
  LEFT JOIN floors f ON f.id = r.floor_id LEFT JOIN seats s ON s.id = r.seat_id
  LEFT JOIN shift_templates st ON st.id = r.shift_id JOIN membership_plans mp ON mp.id = r.plan_id`;

router.get('/pricing', async (req, res, next) => {
  try {
    const { rows } = await query(`${RULE_SELECT} WHERE r.organization_id = $1 AND ($2::uuid IS NULL OR r.library_id = $2)
      ORDER BY l.name, mp.duration_days, r.status, r.effective_from DESC`, [orgOf(req), optUuid(req.query.library_id)]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.post('/pricing', async (req, res, next) => {
  try {
    const b = ruleSchema.parse(req.body);
    await ownLibrary(req, b.library_id);
    await checkRuleRefs(req, b, b.library_id);
    if (b.effective_to && b.effective_from && b.effective_to < b.effective_from) throw new AppError('End date must be after the effective date', 400, 'VALIDATION_ERROR');
    const { rows } = await query(
      `INSERT INTO pricing_rules (organization_id, library_id, floor_id, seat_id, seat_category, shift_id, plan_id, price, discount_pct, promo_label,
         is_renewal, effective_from, effective_to, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12::date, CURRENT_DATE),$13,$14,$15) RETURNING id`,
      [orgOf(req), b.library_id, b.floor_id ?? null, b.seat_id ?? null, b.seat_category ?? null, b.shift_id ?? null, b.plan_id, b.price,
        b.discount_pct ?? 0, b.promo_label ?? null, b.is_renewal ?? false, b.effective_from ?? null, b.effective_to ?? null, b.status ?? 'active', req.user!.id]);
    const { rows: out } = await query(`${RULE_SELECT} WHERE r.id = $1`, [rows[0].id]);
    await logActivity(req, { action: 'pricing.created', resourceType: 'pricing_rule', resourceId: rows[0].id, libraryId: b.library_id, newValues: b });
    return sendSuccess(res, out[0], 'Price saved', 201);
  } catch (err) { next(err); }
});

router.patch('/pricing/:id', async (req, res, next) => {
  try {
    const { rows: ex } = await query('SELECT * FROM pricing_rules WHERE id = $1 AND organization_id = $2', [req.params.id, orgOf(req)]);
    if (!ex[0]) throw new NotFoundError('Price rule');
    const b = ruleSchema.omit({ library_id: true }).partial().parse(req.body);
    await checkRuleRefs(req, b, ex[0].library_id);
    const cols = Object.keys(b).filter(k => (b as any)[k] !== undefined);
    if (!cols.length) throw new AppError('No valid fields to update', 400, 'VALIDATION_ERROR');
    await query(`UPDATE pricing_rules SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')}, updated_at = NOW() WHERE id = $1`, [req.params.id, ...cols.map(c => (b as any)[c])]);
    const { rows: out } = await query(`${RULE_SELECT} WHERE r.id = $1`, [req.params.id]);
    await logActivity(req, { action: 'pricing.updated', resourceType: 'pricing_rule', resourceId: req.params.id, libraryId: ex[0].library_id,
      oldValues: Object.fromEntries(cols.map(c => [c, ex[0][c]])), newValues: b });
    return sendSuccess(res, out[0]);
  } catch (err) { next(err); }
});

router.get('/pricing/quote', async (req, res, next) => {
  try {
    const seatId = optUuid(req.query.seat_id); const planId = optUuid(req.query.plan_id);
    if (!planId) throw new AppError('plan_id is required', 400, 'VALIDATION_ERROR');
    const { rows } = await query('SELECT library_id FROM membership_plans WHERE id = $1 AND organization_id = $2', [planId, orgOf(req)]);
    if (!rows[0]) throw new NotFoundError('Membership plan');
    if (seatId) {
      const s = await query('SELECT 1 FROM seats WHERE id = $1 AND organization_id = $2', [seatId, orgOf(req)]);
      if (!s.rows[0]) throw new NotFoundError('Seat');
    }
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : todayIST();
    return sendSuccess(res, await resolvePrice(null, { seatId, shiftId: optUuid(req.query.shift_id), planId, date, renewal: req.query.renewal === 'true', libraryId: rows[0].library_id }));
  } catch (err) { next(err); }
});

// ── Revenue & collections (O8) ────────────────────────────────────────────
const PAY_BASE = `
  FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id JOIN libraries l ON l.id = b.library_id
  LEFT JOIN members m ON m.id = pt.member_id LEFT JOIN memberships ms ON ms.id = pt.membership_id
  LEFT JOIN membership_plans mp ON mp.id = ms.plan_id LEFT JOIN seats s ON s.id = ms.seat_id
  LEFT JOIN shift_templates st ON st.id = ms.shift_template_id LEFT JOIN profiles rp ON rp.id = pt.collected_by`;

function payFilters(req: Request, startIdx = 2) {
  const q = req.query; const { from, to } = dateRange(q);
  const params: any[] = [from, to, optUuid(q.library_id), optUuid(q.student_id) ?? optUuid(q.member_id), optUuid(q.shift_id),
    typeof q.payment_method === 'string' && q.payment_method ? q.payment_method : null,
    typeof q.payment_status === 'string' && q.payment_status ? q.payment_status : null];
  const i = (n: number) => `$${startIdx + n}`;
  const where = `(pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${i(0)}::date AND ${i(1)}::date
    AND (${i(2)}::uuid IS NULL OR l.id = ${i(2)}) AND (${i(3)}::uuid IS NULL OR pt.member_id = ${i(3)})
    AND (${i(4)}::uuid IS NULL OR ms.shift_template_id = ${i(4)}) AND (${i(5)}::text IS NULL OR pt.payment_method::text = ${i(5)})
    AND (${i(6)}::text IS NULL OR pt.status::text = ${i(6)} OR (${i(6)} = 'refunded' AND pt.transaction_type = 'refund'))`;
  return { where, params, from, to };
}

router.get('/revenue/summary', async (req, res, next) => {
  try {
    const org = orgOf(req); const lib = optUuid(req.query.library_id); const today = todayIST();
    const { from, to } = dateRange(req.query);
    const sumFor = (start: string, end: string) => query(
      `SELECT COALESCE(SUM(${COLLECTED}),0)::float AS v FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id
       WHERE pt.organization_id = $1 AND pt.status = 'completed' AND ($2::uuid IS NULL OR b.library_id = $2)
         AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3::date AND $4::date`, [org, lib, start, end]).then(r => r.rows[0].v);
    const [todayV, weekV, monthV, yearV, rangeV, fees, refunds] = await Promise.all([
      sumFor(today, today), sumFor(addDays(today, -6), today), sumFor(`${today.slice(0, 7)}-01`, today), sumFor(`${today.slice(0, 4)}-01-01`, today), sumFor(from, to),
      query(`SELECT COALESCE(SUM(fr.amount_due),0)::float AS confirmed, COALESCE(SUM(fr.paid),0)::float AS paid, COALESCE(SUM(fr.balance),0)::float AS outstanding,
               COUNT(*) FILTER (WHERE fr.paid > 0 AND fr.balance > 0)::int AS partial_count,
               COALESCE(SUM(fr.paid) FILTER (WHERE fr.paid > 0 AND fr.balance > 0),0)::float AS partial_amount
             FROM (${FEE_BALANCES}) fr WHERE fr.organization_id = $1 AND ($2::uuid IS NULL OR fr.library_id = $2)`, [org, lib]),
      query(`SELECT COALESCE(SUM(pt.amount),0)::float AS v FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id
             WHERE pt.organization_id = $1 AND pt.status = 'completed' AND pt.transaction_type = 'refund' AND ($2::uuid IS NULL OR b.library_id = $2)
               AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3::date AND $4::date`, [org, lib, from, to]),
    ]);
    const f = fees.rows[0];
    return sendSuccess(res, {
      range: { from, to },
      today: todayV, week: weekV, month: monthV, year: yearV, range_collection: rangeV,
      outstanding: f.outstanding, partial_payments: { count: f.partial_count, amount: f.partial_amount }, refunded: refunds.rows[0].v,
      distinctions: { confirmed_fees: f.confirmed, collected: f.paid, outstanding: f.outstanding, refunds: refunds.rows[0].v },
    });
  } catch (err) { next(err); }
});

router.get('/revenue/payments', async (req, res, next) => {
  try {
    const { where, params, from, to } = payFilters(req);
    const { rows } = await query(
      `SELECT pt.id, pt.id AS payment_id, pt.receipt_number, m.full_name AS student_name, COALESCE(m.membership_number,'') AS student_id, l.name AS library_name,
              COALESCE(ms.membership_no, '') AS membership, mp.name AS plan_name, s.seat_number, st.name AS shift_name, pt.payment_date,
              pt.amount::float AS amount, ${COLLECTED}::float AS net, pt.transaction_type, pt.payment_method::text AS payment_method,
              pt.status::text AS status, rp.full_name AS recorded_by
       ${PAY_BASE} WHERE pt.organization_id = $1 AND ${where} ORDER BY pt.payment_date DESC LIMIT 1000`, [orgOf(req), ...params]);
    if (req.query.format === 'xlsx' || req.query.format === 'pdf') {
      return sendExport(res, {
        title: 'Collections', format: String(req.query.format), filters: { from, to, library: req.query.library_id, method: req.query.payment_method },
        columns: [{ key: 'receipt_number', label: 'Receipt' }, { key: 'payment_date', label: 'Date', type: 'date' }, { key: 'student_name', label: 'Student' },
          { key: 'library_name', label: 'Library' }, { key: 'membership', label: 'Membership' }, { key: 'payment_method', label: 'Method' },
          { key: 'recorded_by', label: 'Recorded by' }, { key: 'net', label: 'Amount', type: 'money' }],
        rows, totals: { net: rows.reduce((s: number, r: any) => s + r.net, 0) },
      });
    }
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.get('/revenue/charts', async (req, res, next) => {
  try {
    const group = String(req.query.group ?? 'daily');
    const keyExpr: Record<string, string> = {
      daily: `to_char((pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD')`,
      monthly: `to_char((pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM')`,
      library: 'l.name', seat: `COALESCE(s.seat_number, 'No seat')`, shift: `COALESCE(st.name, 'No shift')`,
      plan: `COALESCE(mp.name, 'Other')`, method: 'pt.payment_method::text',
    };
    const key = keyExpr[group];
    if (!key) throw new AppError('group must be one of daily, monthly, library, seat, shift, plan, method', 400, 'VALIDATION_ERROR');
    const { where, params, from, to } = payFilters(req);
    const { rows } = await query(
      `SELECT ${key} AS label, COALESCE(SUM(${COLLECTED}),0)::float AS value, COUNT(*)::int AS count
       ${PAY_BASE} WHERE pt.organization_id = $1 AND pt.status = 'completed' AND ${where} GROUP BY 1 ORDER BY ${['daily', 'monthly'].includes(group) ? '1' : '2 DESC'}`,
      [orgOf(req), ...params]);
    return sendSuccess(res, { group, range: { from, to }, series: rows });
  } catch (err) { next(err); }
});

// ── Expenses (O9) ─────────────────────────────────────────────────────────
const EXP_SELECT = `
  SELECT e.id, e.expense_no, e.library_id, l.name AS library_name, e.title, e.category, e.amount::float AS amount,
         e.expense_date::text AS expense_date, e.description, e.bill_url, e.remarks, e.status, e.payment_status, e.owner_remarks,
         e.created_at AS submission_date, sp.full_name AS submitted_by, e.decided_at AS approval_date, dp.full_name AS decided_by, e.paid_at
  FROM expenses e JOIN libraries l ON l.id = e.library_id
  LEFT JOIN profiles sp ON sp.id = COALESCE(e.submitted_by, e.created_by) LEFT JOIN profiles dp ON dp.id = e.decided_by`;

router.get('/expenses/summary', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT COUNT(*)::int AS total_count, COALESCE(SUM(amount),0)::float AS total_amount,
              COUNT(*) FILTER (WHERE status='pending')::int AS pending_count, COALESCE(SUM(amount) FILTER (WHERE status='pending'),0)::float AS pending_amount,
              COUNT(*) FILTER (WHERE status='approved')::int AS approved_count, COALESCE(SUM(amount) FILTER (WHERE status='approved'),0)::float AS approved_amount,
              COUNT(*) FILTER (WHERE status='rejected')::int AS rejected_count, COALESCE(SUM(amount) FILTER (WHERE status='rejected'),0)::float AS rejected_amount,
              COUNT(*) FILTER (WHERE payment_status='paid')::int AS paid_count, COALESCE(SUM(amount) FILTER (WHERE payment_status='paid'),0)::float AS paid_amount
       FROM expenses WHERE organization_id = $1 AND ($2::uuid IS NULL OR library_id = $2)`, [orgOf(req), optUuid(req.query.library_id)]);
    const r = rows[0];
    return sendSuccess(res, {
      submitted: { count: r.total_count, amount: r.total_amount }, pending: { count: r.pending_count, amount: r.pending_amount },
      approved: { count: r.approved_count, amount: r.approved_amount }, rejected: { count: r.rejected_count, amount: r.rejected_amount },
      paid: { count: r.paid_count, amount: r.paid_amount },
    });
  } catch (err) { next(err); }
});

router.get('/expenses', async (req, res, next) => {
  try {
    const q = req.query;
    const { rows } = await query(
      `${EXP_SELECT} WHERE e.organization_id = $1 AND ($2::uuid IS NULL OR e.library_id = $2) AND ($3::text IS NULL OR e.status = $3)
         AND ($4::text IS NULL OR e.category = $4) AND ($5::text IS NULL OR e.payment_status = $5)
       ORDER BY (e.status = 'pending') DESC, e.created_at DESC LIMIT 500`,
      [orgOf(req), optUuid(q.library_id), typeof q.status === 'string' && q.status ? q.status : null,
        typeof q.category === 'string' && q.category ? q.category : null, typeof q.payment_status === 'string' && q.payment_status ? q.payment_status : null]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

async function ownExpense(req: Request) {
  const { rows } = await query(`${EXP_SELECT} WHERE e.id = $1 AND e.organization_id = $2`, [req.params.id, orgOf(req)]);
  if (!rows[0]) throw new NotFoundError('Expense');
  return rows[0];
}

router.get('/expenses/:id', async (req, res, next) => {
  try { return sendSuccess(res, await ownExpense(req)); } catch (err) { next(err); }
});

async function decide(req: Request, status: 'approved' | 'rejected', remarks: string | null) {
  const e = await ownExpense(req);
  if (e.status !== 'pending') throw new AppError(`This expense is already ${e.status}`, 409, 'CONFLICT');
  await query(`UPDATE expenses SET status = $2, owner_remarks = COALESCE($3, owner_remarks), decided_by = $4, decided_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [e.id, status, remarks, req.user!.id]);
  await logActivity(req, { action: `expense.${status}`, resourceType: 'expense', resourceId: e.id, libraryId: e.library_id,
    oldValues: { status: e.status }, newValues: { status, remarks, title: e.title, amount: e.amount } });
  const { rows } = await query('SELECT COALESCE(submitted_by, created_by) AS who FROM expenses WHERE id = $1', [e.id]);
  if (rows[0]?.who) {
    await notify(null, { organization_id: orgOf(req), recipient_id: rows[0].who, member_id: null, type: 'expense',
      title: `Expense ${status}: ${e.title}`, body: `${e.expense_no} for ₹${e.amount} was ${status}${remarks ? ` — ${remarks}` : ''}.`, data: { kind: 'expense', expense_id: e.id } });
  }
  return ownExpense(req);
}

router.post('/expenses/:id/approve', async (req, res, next) => {
  try {
    const { remarks } = z.object({ remarks: z.string().trim().max(1000).optional() }).parse(req.body ?? {});
    return sendSuccess(res, await decide(req, 'approved', remarks || null), 'Expense approved');
  } catch (err) { next(err); }
});
router.post('/expenses/:id/reject', async (req, res, next) => {
  try {
    const { remarks } = z.object({ remarks: z.string().trim().min(2, 'Add a reason for rejecting').max(1000) }).parse(req.body ?? {});
    return sendSuccess(res, await decide(req, 'rejected', remarks), 'Expense rejected');
  } catch (err) { next(err); }
});
router.post('/expenses/:id/mark-paid', async (req, res, next) => {
  try {
    const e = await ownExpense(req);
    if (e.status !== 'approved') throw new AppError('Only approved expenses can be marked paid', 409, 'CONFLICT');
    if (e.payment_status === 'paid') throw new AppError('Already marked paid', 409, 'CONFLICT');
    await query(`UPDATE expenses SET payment_status = 'paid', paid_at = NOW(), updated_at = NOW() WHERE id = $1`, [e.id]);
    await logActivity(req, { action: 'expense.paid', resourceType: 'expense', resourceId: e.id, libraryId: e.library_id, oldValues: { payment_status: 'unpaid' }, newValues: { payment_status: 'paid', amount: e.amount } });
    return sendSuccess(res, await ownExpense(req), 'Marked paid');
  } catch (err) { next(err); }
});
router.patch('/expenses/:id/remarks', async (req, res, next) => {
  try {
    const e = await ownExpense(req);
    const { remarks } = z.object({ remarks: z.string().trim().max(1000) }).parse(req.body);
    await query(`UPDATE expenses SET owner_remarks = $2, updated_at = NOW() WHERE id = $1`, [e.id, remarks]);
    await logActivity(req, { action: 'expense.remarks', resourceType: 'expense', resourceId: e.id, libraryId: e.library_id, oldValues: { owner_remarks: e.owner_remarks }, newValues: { owner_remarks: remarks } });
    return sendSuccess(res, await ownExpense(req));
  } catch (err) { next(err); }
});

export default router;
