import { Router } from 'express';
import { query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { COLLECTED, EXPIRING_DAYS, FEE_BALANCES, addDays, dateRange, orgOf, optUuid, todayIST } from './common';

const router = Router();

/** O1 — every number comes from live tables; filters: ?from=&to=&library_id= */
router.get('/dashboard', async (req, res, next) => {
  try {
    const org = orgOf(req);
    const lib = optUuid(req.query.library_id);
    const { from, to } = dateRange(req.query);
    const today = todayIST();
    const libFilter = (col: string, idx: number) => `($${idx}::uuid IS NULL OR ${col} = $${idx}::uuid)`;

    const [libs, payments, expenses, fees, expiring, activity, alertsExtra] = await Promise.all([
      query(
        `SELECT l.id, l.name, COALESCE(l.status::text,'active') AS status,
           (SELECT COUNT(*) FROM floors f WHERE f.library_id = l.id)::int AS total_floors,
           (SELECT COUNT(*) FROM seats s JOIN library_branches b ON b.id = s.branch_id WHERE b.library_id = l.id AND s.is_active)::int AS total_seats,
           (SELECT COUNT(DISTINCT sa.seat_id) FROM seat_allocations sa JOIN library_branches b ON b.id = sa.branch_id
             WHERE b.library_id = l.id AND sa.is_active AND $2::date BETWEEN sa.start_date AND sa.end_date)::int AS occupied_seats,
           (SELECT COUNT(*) FROM seats s JOIN library_branches b ON b.id = s.branch_id
             WHERE b.library_id = l.id AND s.is_active AND s.status::text IN ('blocked','maintenance'))::int AS unusable_seats,
           (SELECT COUNT(*) FROM members m WHERE m.library_id = l.id AND m.deleted_at IS NULL)::int AS total_students,
           (SELECT COUNT(DISTINCT m.id) FROM members m JOIN memberships ms ON ms.member_id = m.id
             WHERE m.library_id = l.id AND m.deleted_at IS NULL AND ms.status = 'active' AND $2::date BETWEEN ms.start_date AND ms.end_date)::int AS active_students
         FROM libraries l WHERE l.organization_id = $1 AND ${libFilter('l.id', 3)} ORDER BY l.created_at`,
        [org, today, lib]
      ),
      query(
        `SELECT b.library_id, pt.payment_date, ${COLLECTED} AS amt, pt.payment_method::text AS method
         FROM payment_transactions pt JOIN library_branches b ON b.id = pt.branch_id
         WHERE pt.organization_id = $1 AND pt.status = 'completed' AND ${libFilter('b.library_id', 2)}
           AND pt.payment_date >= ($3::date - INTERVAL '5 years')`,
        [org, lib, to]
      ),
      query(
        `SELECT library_id, amount::float AS amount, expense_date, status, payment_status FROM expenses
         WHERE organization_id = $1 AND ${libFilter('library_id', 2)}`,
        [org, lib]
      ),
      query(`SELECT COALESCE(SUM(balance),0)::float AS pending, COUNT(*) FILTER (WHERE balance > 0)::int AS n
             FROM (${FEE_BALANCES}) fr WHERE fr.organization_id = $1 AND ${libFilter('fr.library_id', 2)}`, [org, lib]),
      query(
        `SELECT COUNT(*)::int AS n FROM memberships ms JOIN members m ON m.id = ms.member_id
         WHERE ms.organization_id = $1 AND ms.status = 'active' AND ms.end_date BETWEEN $3::date AND $3::date + ${EXPIRING_DAYS}
           AND ${libFilter('m.library_id', 2)}`,
        [org, lib, today]
      ),
      query(
        `SELECT a.action, a.resource_type, a.new_values, a.created_at, p.full_name
         FROM audit_logs a LEFT JOIN profiles p ON p.id = a.user_id
         WHERE a.organization_id = $1 AND ${libFilter('a.library_id', 2)}
           AND a.action IN ('student.registered','booking.created','booking.approved','booking.rejected','payment.recorded','expense.submitted','expense.approved','expense.rejected','complaint.created','account.registered')
         ORDER BY a.created_at DESC LIMIT 12`,
        [org, lib]
      ),
      query(
        `SELECT
           (SELECT COUNT(*) FROM profiles p WHERE p.organization_id = $1 AND p.role IN ('librarian','branch_manager','staff')
              AND (NOT p.is_active OR p.last_login_at IS NULL OR p.last_login_at < NOW() - INTERVAL '14 days'))::int AS inactive_librarians`,
        [org]
      ),
    ]);

    const inRange = (d: any) => { const s = new Date(d).toISOString().slice(0, 10); return s >= from && s <= to; };
    const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
    const pays = payments.rows.map((r: any) => ({ lib: r.library_id, date: new Date(new Date(r.payment_date).getTime() + 330 * 60000).toISOString().slice(0, 10), amt: Number(r.amt) }));
    const L = libs.rows;
    const totalSeats = L.reduce((a: number, l: any) => a + l.total_seats, 0);
    const occupied = L.reduce((a: number, l: any) => a + l.occupied_seats, 0);
    const unusable = L.reduce((a: number, l: any) => a + l.unusable_seats, 0);

    const libraries = L.map((l: any) => ({
      id: l.id, name: l.name, status: l.status, total_floors: l.total_floors,
      total_seats: l.total_seats, occupied_seats: l.occupied_seats,
      available_seats: Math.max(0, l.total_seats - l.occupied_seats - l.unusable_seats),
      occupancy_pct: l.total_seats ? Math.round((l.occupied_seats / l.total_seats) * 100) : 0,
      total_students: l.total_students, active_students: l.active_students,
      monthly_collection: sum(pays.filter(p => p.lib === l.id && p.date >= from && p.date <= to).map(p => p.amt)),
      monthly_expenses: sum(expenses.rows.filter((e: any) => e.library_id === l.id && e.status !== 'rejected' && inRange(e.expense_date)).map((e: any) => e.amount)),
    }));

    // Revenue series
    const daily = Array.from({ length: 30 }, (_, i) => addDays(to, i - 29)).map(d => ({ label: d, value: sum(pays.filter(p => p.date === d).map(p => p.amt)) }));
    const weekly = Array.from({ length: 12 }, (_, i) => {
      const end = addDays(to, -7 * (11 - i)); const start = addDays(end, -6);
      return { label: start, value: sum(pays.filter(p => p.date >= start && p.date <= end).map(p => p.amt)) };
    });
    const monthKeys = Array.from({ length: 12 }, (_, i) => { const d = new Date(`${to.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - (11 - i)); return d.toISOString().slice(0, 7); });
    const monthly = monthKeys.map(m => ({ label: m, value: sum(pays.filter(p => p.date.startsWith(m)).map(p => p.amt)) }));
    const year = Number(to.slice(0, 4));
    const yearly = Array.from({ length: 5 }, (_, i) => String(year - 4 + i)).map(y => ({ label: y, value: sum(pays.filter(p => p.date.startsWith(y)).map(p => p.amt)) }));
    const by_library = libraries.map(l => ({ label: l.name, value: l.monthly_collection, library_id: l.id }));

    const lowOccupancy = libraries.filter(l => l.total_seats > 0 && l.occupancy_pct < 30 && l.status === 'active');
    const pendingExpenses = expenses.rows.filter((e: any) => e.status === 'pending');
    const alerts = [
      { type: 'expiring_memberships', title: 'Memberships expiring soon', count: expiring.rows[0].n, severity: 'warning' },
      { type: 'pending_expenses', title: 'Expenses waiting for approval', count: pendingExpenses.length, severity: 'warning' },
      { type: 'outstanding_fees', title: 'Students with outstanding fees', count: fees.rows[0].n, amount: fees.rows[0].pending, severity: 'error' },
      { type: 'low_occupancy', title: 'Libraries with low seat occupancy', count: lowOccupancy.length, items: lowOccupancy.map(l => l.name), severity: 'info' },
      { type: 'inactive_librarians', title: 'Inactive librarian accounts', count: alertsExtra.rows[0].inactive_librarians, severity: 'neutral' },
    ].filter(a => a.count > 0);

    const label: Record<string, string> = {
      'student.registered': 'New student registration', 'account.registered': 'New account',
      'booking.created': 'New booking request', 'booking.approved': 'Booking approved', 'booking.rejected': 'Booking rejected',
      'payment.recorded': 'Offline payment recorded', 'expense.submitted': 'New expense submitted',
      'expense.approved': 'Expense approved', 'expense.rejected': 'Expense rejected', 'complaint.created': 'New complaint',
    };
    const recent_activity = activity.rows.map((a: any) => ({
      type: a.action, title: label[a.action] ?? a.action,
      subtitle: [a.full_name, a.new_values?.amount ? `₹${a.new_values.amount}` : null, a.new_values?.title ?? a.new_values?.student_name ?? null].filter(Boolean).join(' · '),
      at: a.created_at,
    }));

    return sendSuccess(res, {
      range: { from, to },
      cards: {
        total_libraries: L.length,
        active_libraries: L.filter((l: any) => l.status === 'active').length,
        total_floors: L.reduce((a: number, l: any) => a + l.total_floors, 0),
        total_seats: totalSeats,
        total_students: L.reduce((a: number, l: any) => a + l.total_students, 0),
        active_students: L.reduce((a: number, l: any) => a + l.active_students, 0),
        occupied_seats: occupied,
        available_seats: Math.max(0, totalSeats - occupied - unusable),
        monthly_collection: sum(pays.filter(p => p.date >= from && p.date <= to).map(p => p.amt)),
        monthly_expenses: sum(expenses.rows.filter((e: any) => e.status !== 'rejected' && inRange(e.expense_date)).map((e: any) => e.amount)),
        pending_fees: fees.rows[0].pending,
        expiring_memberships: expiring.rows[0].n,
      },
      revenue: { daily, weekly, monthly, yearly, by_library },
      libraries,
      recent_activity,
      alerts,
    });
  } catch (err) { next(err); }
});

export default router;
