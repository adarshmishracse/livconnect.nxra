import { Router, Request } from 'express';
import { query } from '../../db/pool';
import { AppError } from '../../utils/errors';
import { sendExport, ExportColumn } from '../../reports/export';
import { COLLECTED, FEE_BALANCES, MEMBERSHIP_STATUS, dateRange, orgOf, optUuid, todayIST } from './common';

const router = Router();

interface Report { title: string; columns: ExportColumn[]; rows: any[]; totals?: Record<string, any>; chart?: { label: string; value: number }[] }
type Builder = (ctx: { org: string; lib: string | null; from: string; to: string; today: string; req: Request }) => Promise<Report>;

const PAY_JOIN = `FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id JOIN libraries l ON l.id = b.library_id`;
const PAY_WHERE = `pt.organization_id = $1 AND pt.status = 'completed' AND ($2::uuid IS NULL OR l.id = $2)
  AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3::date AND $4::date`;
const sum = (rows: any[], k: string) => Math.round(rows.reduce((s, r) => s + Number(r[k] ?? 0), 0) * 100) / 100;
const money = (key: string, label: string): ExportColumn => ({ key, label, type: 'money' });
const num = (key: string, label: string): ExportColumn => ({ key, label, type: 'number' });

async function collectionBy(c: Parameters<Builder>[0], keySql: string, label: string, title: string): Promise<Report> {
  const { rows } = await query(
    `SELECT ${keySql} AS period, COUNT(*) FILTER (WHERE pt.transaction_type <> 'refund')::int AS payments,
            COALESCE(SUM(pt.net_amount) FILTER (WHERE pt.transaction_type <> 'refund'),0)::float AS collected,
            COALESCE(SUM(pt.amount) FILTER (WHERE pt.transaction_type = 'refund'),0)::float AS refunds,
            COALESCE(SUM(${COLLECTED}),0)::float AS net
     ${PAY_JOIN} WHERE ${PAY_WHERE} GROUP BY 1 ORDER BY 1`, [c.org, c.lib, c.from, c.to]);
  return {
    title, rows,
    columns: [{ key: 'period', label }, num('payments', 'Payments'), money('collected', 'Collected'), money('refunds', 'Refunds'), money('net', 'Net')],
    totals: { payments: sum(rows, 'payments'), collected: sum(rows, 'collected'), refunds: sum(rows, 'refunds'), net: sum(rows, 'net') },
    chart: rows.map((r: any) => ({ label: String(r.period), value: r.net })),
  };
}

const REPORTS: Record<string, Builder> = {
  'library-collection': async (c) => {
    const { rows } = await query(
      `SELECT l.name AS library, COUNT(pt.id) FILTER (WHERE pt.transaction_type <> 'refund')::int AS payments,
              COALESCE(SUM(${COLLECTED}),0)::float AS net
       FROM libraries l LEFT JOIN library_branches b ON b.library_id = l.id
       LEFT JOIN payment_transactions pt ON pt.branch_id = b.id AND pt.status = 'completed'
         AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3::date AND $4::date
       WHERE l.organization_id = $1 AND ($2::uuid IS NULL OR l.id = $2) GROUP BY l.name ORDER BY 3 DESC`, [c.org, c.lib, c.from, c.to]);
    return { title: 'Library-wise collection', rows, columns: [{ key: 'library', label: 'Library' }, num('payments', 'Payments'), money('net', 'Collected')],
      totals: { payments: sum(rows, 'payments'), net: sum(rows, 'net') }, chart: rows.map((r: any) => ({ label: r.library, value: r.net })) };
  },
  'daily-collection': (c) => collectionBy(c, `to_char((pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date,'YYYY-MM-DD')`, 'Date', 'Daily collection'),
  'monthly-collection': (c) => collectionBy(c, `to_char((pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date,'YYYY-MM')`, 'Month', 'Monthly collection'),
  'yearly-collection': (c) => collectionBy(c, `to_char((pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date,'YYYY')`, 'Year', 'Yearly collection'),
  expenses: async (c) => {
    const { rows } = await query(
      `SELECT e.expense_no, e.expense_date::text AS date, l.name AS library, e.title, e.category, e.status, e.payment_status, e.amount::float AS amount
       FROM expenses e JOIN libraries l ON l.id = e.library_id
       WHERE e.organization_id = $1 AND ($2::uuid IS NULL OR e.library_id = $2) AND e.expense_date BETWEEN $3 AND $4 ORDER BY e.expense_date`, [c.org, c.lib, c.from, c.to]);
    const byCat = new Map<string, number>(); rows.forEach((r: any) => byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount));
    return { title: 'Expense report', rows,
      columns: [{ key: 'expense_no', label: 'Expense ID' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'library', label: 'Library' }, { key: 'title', label: 'Title' },
        { key: 'category', label: 'Category' }, { key: 'status', label: 'Approval' }, { key: 'payment_status', label: 'Payment' }, money('amount', 'Amount')],
      totals: { amount: sum(rows, 'amount') }, chart: [...byCat].map(([label, value]) => ({ label, value })) };
  },
  'student-registrations': async (c) => {
    const { rows } = await query(
      `SELECT m.registration_date::text AS date, m.membership_number AS student_id, m.full_name AS name, m.phone, l.name AS library
       FROM members m JOIN libraries l ON l.id = m.library_id
       WHERE m.organization_id = $1 AND ($2::uuid IS NULL OR m.library_id = $2) AND m.registration_date BETWEEN $3 AND $4 ORDER BY m.registration_date`, [c.org, c.lib, c.from, c.to]);
    const byDay = new Map<string, number>(); rows.forEach((r: any) => byDay.set(r.date, (byDay.get(r.date) ?? 0) + 1));
    return { title: 'Student registrations', rows,
      columns: [{ key: 'date', label: 'Registered', type: 'date' }, { key: 'student_id', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'phone', label: 'Mobile' }, { key: 'library', label: 'Library' }],
      totals: { student_id: `${rows.length} students` }, chart: [...byDay].map(([label, value]) => ({ label, value })) };
  },
  'active-memberships': (c) => membershipReport(c, 'active'),
  'expired-memberships': (c) => membershipReport(c, 'expired'),
  attendance: async (c) => {
    const { rows } = await query(
      `SELECT ar.attendance_date::text AS date, m.membership_number AS student_id, m.full_name AS name, l.name AS library, st.name AS shift,
              to_char(ar.check_in_time AT TIME ZONE 'Asia/Kolkata','HH24:MI') AS check_in, ar.status::text AS status, COALESCE(ar.verification,'manual') AS verification
       FROM attendance_records ar JOIN members m ON m.id = ar.member_id JOIN libraries l ON l.id = m.library_id
       LEFT JOIN shift_templates st ON st.id = ar.shift_template_id
       WHERE m.organization_id = $1 AND ($2::uuid IS NULL OR m.library_id = $2) AND ar.attendance_date BETWEEN $3 AND $4
       ORDER BY ar.attendance_date DESC, ar.check_in_time`, [c.org, c.lib, c.from, c.to]);
    const byDay = new Map<string, number>(); rows.filter((r: any) => r.verification !== 'gps_failed').forEach((r: any) => byDay.set(r.date, (byDay.get(r.date) ?? 0) + 1));
    return { title: 'Attendance records', rows,
      columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'student_id', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'library', label: 'Library' },
        { key: 'shift', label: 'Shift' }, { key: 'check_in', label: 'Check-in' }, { key: 'status', label: 'Status' }, { key: 'verification', label: 'Verification' }],
      totals: { student_id: `${rows.length} records` }, chart: [...byDay].sort().map(([label, value]) => ({ label, value })) };
  },
  'seat-occupancy': async (c) => {
    const { rows } = await query(
      `SELECT l.name AS library, f.name AS floor, st.name AS shift,
              (SELECT COUNT(*) FROM seats s WHERE s.branch_id = st.branch_id AND s.is_active AND s.floor_id IS NOT DISTINCT FROM f.id)::int AS total_seats,
              (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa JOIN seats s ON s.id = sa.seat_id
                 WHERE sa.shift_template_id = st.id AND sa.is_active AND $3::date BETWEEN sa.start_date AND sa.end_date
                   AND s.floor_id IS NOT DISTINCT FROM f.id)::int AS occupied
       FROM libraries l JOIN library_branches b ON b.library_id = l.id JOIN shift_templates st ON st.branch_id = b.id AND st.is_active
       LEFT JOIN floors f ON f.library_id = l.id
       WHERE l.organization_id = $1 AND ($2::uuid IS NULL OR l.id = $2)
       ORDER BY l.name, f.floor_number NULLS FIRST, st.start_time`, [c.org, c.lib, c.to]);
    const out = rows.map((r: any) => ({ ...r, floor: r.floor ?? '—', available: Math.max(0, r.total_seats - r.occupied), occupancy_pct: r.total_seats ? Math.round((r.occupied / r.total_seats) * 100) : 0 }));
    return { title: `Seat occupancy (${c.to})`, rows: out,
      columns: [{ key: 'library', label: 'Library' }, { key: 'floor', label: 'Floor' }, { key: 'shift', label: 'Shift' }, num('total_seats', 'Seats'),
        num('occupied', 'Occupied'), num('available', 'Available'), num('occupancy_pct', 'Occupancy %')],
      totals: { total_seats: sum(out, 'total_seats'), occupied: sum(out, 'occupied'), available: sum(out, 'available') },
      chart: out.map((r: any) => ({ label: `${r.library} · ${r.shift}`, value: r.occupancy_pct })) };
  },
  'shift-students': async (c) => {
    const { rows } = await query(
      `SELECT l.name AS library, st.name AS shift, to_char(st.start_time,'HH24:MI') || '–' || to_char(st.end_time,'HH24:MI') AS timing,
              m.membership_number AS student_id, m.full_name AS name, s.seat_number AS seat, ms.end_date::text AS expiry
       FROM memberships ms JOIN members m ON m.id = ms.member_id JOIN libraries l ON l.id = m.library_id
       JOIN shift_templates st ON st.id = ms.shift_template_id LEFT JOIN seats s ON s.id = ms.seat_id
       WHERE ms.organization_id = $1 AND ($2::uuid IS NULL OR m.library_id = $2) AND ms.status = 'active' AND $3::date BETWEEN ms.start_date AND ms.end_date
         AND m.deleted_at IS NULL ORDER BY l.name, st.start_time, m.full_name`, [c.org, c.lib, c.to]);
    const byShift = new Map<string, number>(); rows.forEach((r: any) => byShift.set(`${r.library} · ${r.shift}`, (byShift.get(`${r.library} · ${r.shift}`) ?? 0) + 1));
    return { title: 'Shift-wise students', rows,
      columns: [{ key: 'library', label: 'Library' }, { key: 'shift', label: 'Shift' }, { key: 'timing', label: 'Timing' }, { key: 'student_id', label: 'Student ID' },
        { key: 'name', label: 'Name' }, { key: 'seat', label: 'Seat' }, { key: 'expiry', label: 'Expiry', type: 'date' }],
      totals: { student_id: `${rows.length} students` }, chart: [...byShift].map(([label, value]) => ({ label, value })) };
  },
  'pending-payments': async (c) => {
    const { rows } = await query(
      `SELECT m.membership_number AS student_id, m.full_name AS name, m.phone, l.name AS library, fr.description, fr.due_date::text AS due_date,
              fr.amount_due::float AS total, fr.paid, fr.balance
       FROM (${FEE_BALANCES}) fr JOIN members m ON m.id = fr.member_id JOIN libraries l ON l.id = fr.library_id
       WHERE fr.organization_id = $1 AND ($2::uuid IS NULL OR fr.library_id = $2) AND fr.balance > 0 ORDER BY fr.due_date`, [c.org, c.lib]);
    return { title: 'Pending payments', rows,
      columns: [{ key: 'student_id', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'phone', label: 'Mobile' }, { key: 'library', label: 'Library' },
        { key: 'due_date', label: 'Due', type: 'date' }, money('total', 'Total fee'), money('paid', 'Paid'), money('balance', 'Remaining')],
      totals: { total: sum(rows, 'total'), paid: sum(rows, 'paid'), balance: sum(rows, 'balance') } };
  },
  'librarian-activity': async (c) => {
    const { rows } = await query(
      `SELECT COALESCE(p.full_name, sm.full_name) AS librarian, l.name AS library,
              (SELECT COUNT(*) FROM payment_transactions pt WHERE pt.collected_by = p.id AND pt.status = 'completed' AND pt.transaction_type <> 'refund'
                 AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3 AND $4)::int AS payments,
              (SELECT COALESCE(SUM(pt.net_amount),0) FROM payment_transactions pt WHERE pt.collected_by = p.id AND pt.status = 'completed' AND pt.transaction_type <> 'refund'
                 AND (pt.payment_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $3 AND $4)::float AS collected,
              (SELECT COUNT(*) FROM booking_requests br WHERE br.decided_by = p.id AND br.status = 'approved' AND br.decided_at::date BETWEEN $3 AND $4)::int AS approvals,
              (SELECT COUNT(*) FROM expenses e WHERE COALESCE(e.submitted_by, e.created_by) = p.id AND e.expense_date BETWEEN $3 AND $4)::int AS expenses,
              (SELECT COUNT(*) FROM audit_logs a WHERE a.user_id = p.id AND a.created_at::date BETWEEN $3 AND $4)::int AS actions,
              to_char(p.last_login_at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD HH24:MI') AS last_login
       FROM staff_members sm JOIN libraries l ON l.id = sm.library_id LEFT JOIN profiles p ON p.id = sm.profile_id
       WHERE sm.organization_id = $1 AND ($2::uuid IS NULL OR sm.library_id = $2) ORDER BY 1`, [c.org, c.lib, c.from, c.to]);
    return { title: 'Librarian activity', rows,
      columns: [{ key: 'librarian', label: 'Librarian' }, { key: 'library', label: 'Library' }, num('payments', 'Payments'), money('collected', 'Collected'),
        num('approvals', 'Booking approvals'), num('expenses', 'Expenses'), num('actions', 'Actions'), { key: 'last_login', label: 'Last login' }],
      totals: { payments: sum(rows, 'payments'), collected: sum(rows, 'collected'), approvals: sum(rows, 'approvals') },
      chart: rows.map((r: any) => ({ label: r.librarian, value: r.collected })) };
  },
};

async function membershipReport(c: Parameters<Builder>[0], kind: 'active' | 'expired'): Promise<Report> {
  const { rows } = await query(
    `SELECT * FROM (
       SELECT ms.membership_no, m.membership_number AS student_id, m.full_name AS name, l.name AS library, mp.name AS plan, st.name AS shift,
              s.seat_number AS seat, ms.start_date::text AS start_date, ms.end_date::text AS end_date, ms.agreed_fee::float AS fee,
              ${MEMBERSHIP_STATUS('$3::date')} AS status
       FROM memberships ms JOIN members m ON m.id = ms.member_id JOIN libraries l ON l.id = m.library_id
       LEFT JOIN membership_plans mp ON mp.id = ms.plan_id LEFT JOIN shift_templates st ON st.id = ms.shift_template_id LEFT JOIN seats s ON s.id = ms.seat_id
       WHERE ms.organization_id = $1 AND ($2::uuid IS NULL OR m.library_id = $2) AND m.deleted_at IS NULL) x
     WHERE ${kind === 'active' ? "x.status IN ('active','expiring')" : "x.status = 'expired' AND x.end_date::date BETWEEN $4::date AND $3::date"}
     ORDER BY x.end_date`, kind === 'active' ? [c.org, c.lib, c.today] : [c.org, c.lib, c.to, c.from]);
  return {
    title: kind === 'active' ? 'Active memberships' : 'Expired memberships', rows,
    columns: [{ key: 'membership_no', label: 'Membership' }, { key: 'name', label: 'Student' }, { key: 'library', label: 'Library' }, { key: 'plan', label: 'Plan' },
      { key: 'shift', label: 'Shift' }, { key: 'seat', label: 'Seat' }, { key: 'start_date', label: 'Start', type: 'date' }, { key: 'end_date', label: 'Expiry', type: 'date' },
      money('fee', 'Agreed fee')],
    totals: { fee: sum(rows, 'fee'), membership_no: `${rows.length} memberships` },
  };
}

router.get('/reports', (_req, res) => res.json({ success: true, data: Object.keys(REPORTS) }));

router.get('/reports/:type', async (req, res, next) => {
  try {
    const build = REPORTS[req.params.type!];
    if (!build) throw new AppError(`Unknown report. Use one of: ${Object.keys(REPORTS).join(', ')}`, 404, 'NOT_FOUND');
    const { from, to } = dateRange(req.query);
    const lib = optUuid(req.query.library_id);
    let libraryName: string | undefined;
    if (lib) {
      const { rows } = await query('SELECT name FROM libraries WHERE id = $1 AND organization_id = $2', [lib, orgOf(req)]);
      if (!rows[0]) throw new AppError('Library not found', 404, 'NOT_FOUND');
      libraryName = rows[0].name;
    }
    const r = await build({ org: orgOf(req), lib, from, to, today: todayIST(), req });
    return sendExport(res, { ...r, format: String(req.query.format ?? 'json'), filters: { from, to, library: libraryName ?? 'All libraries' } });
  } catch (err) { next(err); }
});

export default router;
