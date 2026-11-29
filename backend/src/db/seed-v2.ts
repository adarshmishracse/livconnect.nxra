import bcrypt from 'bcryptjs';
import { PoolClient } from 'pg';
import { pool } from './pool';
import { logger } from '../utils/logger';
import { istNow, addDays } from '../utils/time';
import { activeJoinCode } from '../utils/access';

// Idempotent demo data for the V2 scope. Safe to run any number of times.
const TODAY = istNow().date;
const MONTH_START = `${TODAY.slice(0, 7)}-01`;

type Db = PoolClient;

async function ensureProfile(db: Db, p: { phone: string; name: string; role: string; orgId: string | null; password: string; email?: string }) {
  const { rows } = await db.query('SELECT id FROM profiles WHERE phone = $1', [p.phone]);
  if (rows[0]) return rows[0].id as string;
  const hash = await bcrypt.hash(p.password, 12);
  const { rows: created } = await db.query(
    `INSERT INTO profiles (full_name, email, phone, password_hash, role, organization_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [p.name, p.email ?? null, p.phone, hash, p.role, p.orgId]
  );
  return created[0].id as string;
}

async function ensureLibrary(db: Db, orgId: string, l: {
  name: string; code: string; address: string; city: string; lat: number; lng: number; opens: string; closes: string;
}) {
  let { rows } = await db.query('SELECT id FROM libraries WHERE organization_id = $1 AND name = $2', [orgId, l.name]);
  if (!rows[0]) {
    ({ rows } = await db.query(
      `INSERT INTO libraries (organization_id, name, code, address, city) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [orgId, l.name, l.code, l.address, l.city]
    ));
  }
  const id = rows[0].id as string;
  await db.query(
    `UPDATE libraries SET address = $2, city = $3, latitude = $4, longitude = $5, opens_at = $6, closes_at = $7,
            attendance_radius_m = 150, timing_updated_at = COALESCE(timing_updated_at, NOW() - INTERVAL '10 days'), status = 'active'
     WHERE id = $1`,
    [id, l.address, l.city, l.lat, l.lng, l.opens, l.closes]
  );
  let { rows: br } = await db.query(
    'SELECT id FROM library_branches WHERE library_id = $1 ORDER BY is_main_branch DESC, created_at LIMIT 1', [id]);
  if (!br[0]) {
    ({ rows: br } = await db.query(
      `INSERT INTO library_branches (library_id, organization_id, name, code, address, city, is_main_branch)
       VALUES ($1, $2, $3, 'MAIN', $4, $5, true) RETURNING id`,
      [id, orgId, l.name, l.address, l.city]
    ));
  }
  return { id, branchId: br[0].id as string };
}

async function ensureSeats(db: Db, orgId: string, branchId: string, prefix: string, count: number) {
  for (let n = 1; n <= count; n++) {
    await db.query(
      `INSERT INTO seats (branch_id, organization_id, seat_number) VALUES ($1, $2, $3) ON CONFLICT (branch_id, seat_number) DO NOTHING`,
      [branchId, orgId, `${prefix}${String(n).padStart(3, '0')}`]
    );
  }
  await db.query(`UPDATE libraries SET total_seats = (SELECT COUNT(*) FROM seats WHERE branch_id = $1 AND is_active)
                  WHERE id = (SELECT library_id FROM library_branches WHERE id = $1)`, [branchId]);
}

async function ensureShift(db: Db, orgId: string, branchId: string, s: { name: string; start: string; end: string; price: number }) {
  const { rows } = await db.query('SELECT id FROM shift_templates WHERE branch_id = $1 AND name = $2', [branchId, s.name]);
  if (rows[0]) {
    await db.query('UPDATE shift_templates SET base_fee = $2, is_active = true WHERE id = $1', [rows[0].id, s.price]);
    return rows[0].id as string;
  }
  const { rows: created } = await db.query(
    `INSERT INTO shift_templates (branch_id, organization_id, name, start_time, end_time, is_overnight, base_fee)
     VALUES ($1, $2, $3, $4, $5, $5::time < $4::time, $6) RETURNING id`,
    [branchId, orgId, s.name, s.start, s.end, s.price]
  );
  return created[0].id as string;
}

async function seed() {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');

    // Owner + organization
    let { rows: owner } = await db.query('SELECT id, organization_id FROM profiles WHERE phone = $1', ['9876543210']);
    let orgId: string;
    if (owner[0]?.organization_id) {
      orgId = owner[0].organization_id;
    } else {
      const { rows: org } = await db.query(
        `INSERT INTO organizations (name, slug) VALUES ('Demo Library Group', 'demo-library') ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`);
      orgId = org[0].id;
      await ensureProfile(db, { phone: '9876543210', name: 'Admin User', role: 'library_owner', orgId, password: 'Admin@123', email: 'admin@demo.com' });
      ({ rows: owner } = await db.query('SELECT id, organization_id FROM profiles WHERE phone = $1', ['9876543210']));
    }
    const ownerId = owner[0].id as string;

    // Libraries (Lucknow)
    const central = await ensureLibrary(db, orgId, {
      name: 'City Central Library', code: 'CLB', address: '12 Hazratganj Main Road, Lucknow', city: 'Lucknow',
      lat: 26.8500, lng: 80.9462, opens: '06:00', closes: '22:00',
    });
    const gomti = await ensureLibrary(db, orgId, {
      name: 'Gomti Library', code: 'GML', address: 'Vibhuti Khand, Gomti Nagar, Lucknow', city: 'Lucknow',
      lat: 26.8530, lng: 81.0050, opens: '07:00', closes: '21:00',
    });
    await ensureSeats(db, orgId, central.branchId, 'S', 40);
    await ensureSeats(db, orgId, gomti.branchId, 'G', 30);

    const centralShifts: Record<string, string> = {};
    for (const s of [
      { name: 'Early Morning', start: '06:00', end: '10:00', price: 500 },
      { name: 'Morning', start: '10:00', end: '14:00', price: 600 },
      { name: 'Afternoon', start: '14:00', end: '18:00', price: 600 },
      { name: 'Evening', start: '18:00', end: '22:00', price: 550 },
      { name: 'Full Day', start: '06:00', end: '22:00', price: 1200 },
    ]) centralShifts[s.name] = await ensureShift(db, orgId, central.branchId, s);
    for (const s of [
      { name: 'Morning', start: '07:00', end: '14:00', price: 700 },
      { name: 'Evening', start: '14:00', end: '21:00', price: 700 },
    ]) await ensureShift(db, orgId, gomti.branchId, s);

    await activeJoinCode(db, central.id, orgId, ownerId);
    await activeJoinCode(db, gomti.id, orgId, ownerId);

    // Librarian assigned to City Central
    const librarianId = await ensureProfile(db, { phone: '9876543213', name: 'Neha Verma', role: 'librarian', orgId, password: 'Manager@123' });
    await db.query(`UPDATE profiles SET organization_id = $2, is_active = true WHERE id = $1`, [librarianId, orgId]);
    const { rows: staff } = await db.query('SELECT id FROM staff_members WHERE profile_id = $1', [librarianId]);
    if (staff[0]) {
      await db.query(`UPDATE staff_members SET library_id = $2, branch_id = $3, is_active = true, organization_id = $4 WHERE profile_id = $1`,
        [librarianId, central.id, central.branchId, orgId]);
    } else {
      await db.query(
        `INSERT INTO staff_members (profile_id, organization_id, library_id, branch_id, full_name, phone, role, designation, join_date)
         VALUES ($1, $2, $3, $4, 'Neha Verma', '9876543213', 'librarian', 'Librarian', $5)`,
        [librarianId, orgId, central.id, central.branchId, TODAY]
      );
    }
    for (let i = 1; i <= 5; i++) {
      await db.query(
        `INSERT INTO staff_attendance (organization_id, library_id, profile_id, attendance_date, check_in_time, latitude, longitude)
         VALUES ($1, $2, $3, $4, ($4::date + TIME '08:55') AT TIME ZONE 'Asia/Kolkata', 26.8501, 80.9463)
         ON CONFLICT (profile_id, attendance_date) DO NOTHING`,
        [orgId, central.id, librarianId, addDays(TODAY, -i)]
      );
    }

    // Student 1: joined, seat + Full Day shift, membership ends in 2 days (shows the reminder popup)
    const rahulId = await ensureProfile(db, { phone: '9876500001', name: 'Rahul Sharma', role: 'member', orgId: null, password: 'Student@123' });
    let { rows: rm } = await db.query(
      'SELECT id FROM members WHERE profile_id = $1 AND library_id = $2 ORDER BY created_at LIMIT 1', [rahulId, central.id]);
    if (!rm[0]) {
      ({ rows: rm } = await db.query('SELECT id FROM members WHERE phone = $1 AND library_id = $2 LIMIT 1', ['9876500001', central.id]));
      if (rm[0]) {
        await db.query('UPDATE members SET profile_id = $2 WHERE id = $1', [rm[0].id, rahulId]);
      } else {
        ({ rows: rm } = await db.query(
          `INSERT INTO members (profile_id, organization_id, library_id, branch_id, membership_number, full_name, phone, status)
           VALUES ($1, $2, $3, $4, 'STU0001', 'Rahul Sharma', '9876500001', 'active')
           ON CONFLICT (membership_number) DO UPDATE SET membership_number = members.membership_number || 'X' RETURNING id`,
          [rahulId, orgId, central.id, central.branchId]
        ));
      }
    }
    const rahulMember = rm[0].id as string;
    await db.query(`UPDATE members SET deleted_at = NULL, status = 'active' WHERE id = $1`, [rahulMember]);
    const start = addDays(TODAY, -28);
    const end = addDays(TODAY, 2);
    const { rows: seat40 } = await db.query(`SELECT id FROM seats WHERE branch_id = $1 AND seat_number = 'S040'`, [central.branchId]);
    let { rows: ms } = await db.query(
      `SELECT id FROM memberships WHERE member_id = $1 AND status IN ('active', 'pending', 'expired') ORDER BY end_date DESC LIMIT 1`, [rahulMember]);
    if (!ms[0]) {
      ({ rows: ms } = await db.query(
        `INSERT INTO memberships (member_id, shift_template_id, seat_id, organization_id, branch_id, start_date, end_date, fee_amount, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 1200, 'active', $8) RETURNING id`,
        [rahulMember, centralShifts['Full Day'], seat40[0].id, orgId, central.branchId, start, end, librarianId]
      ));
    }
    await db.query(
      `UPDATE memberships SET start_date = LEAST(start_date, $2::date), end_date = $3, status = 'active',
              shift_template_id = $4, seat_id = $5 WHERE id = $1`,
      [ms[0].id, start, end, centralShifts['Full Day'], seat40[0].id]
    );
    const { rows: alloc } = await db.query('SELECT id FROM seat_allocations WHERE membership_id = $1 AND is_active', [ms[0].id]);
    if (alloc[0]) {
      await db.query(`UPDATE seat_allocations SET end_date = $2, seat_id = $3, shift_template_id = $4 WHERE id = $1`,
        [alloc[0].id, end, seat40[0].id, centralShifts['Full Day']]);
    } else {
      await db.query(
        `INSERT INTO seat_allocations (membership_id, seat_id, shift_template_id, member_id, organization_id, branch_id, start_date, end_date, allocated_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [ms[0].id, seat40[0].id, centralShifts['Full Day'], rahulMember, orgId, central.branchId, start, end, librarianId]
      );
    }
    for (let i = 1; i <= 10; i++) {
      const day = addDays(TODAY, -i);
      await db.query(
        `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, seat_id, organization_id, branch_id,
           attendance_date, check_in_time, status, check_in_method)
         VALUES ($1, $2, $3, $4, $5, $6, $7, ($7::date + TIME '09:05') AT TIME ZONE 'Asia/Kolkata', 'present', 'location')
         ON CONFLICT (member_id, shift_template_id, attendance_date) DO NOTHING`,
        [rahulMember, ms[0].id, centralShifts['Full Day'], seat40[0].id, orgId, central.branchId, day]
      );
    }

    // Student 2: pending joining request
    const priyaId = await ensureProfile(db, { phone: '9876500002', name: 'Priya Verma', role: 'member', orgId: null, password: 'Student@123' });
    const { rows: pr } = await db.query(
      `SELECT 1 FROM join_requests WHERE profile_id = $1 AND library_id = $2 AND status = 'pending'`, [priyaId, central.id]);
    const { rows: priyaMember } = await db.query('SELECT 1 FROM members WHERE profile_id = $1 AND deleted_at IS NULL', [priyaId]);
    if (!pr[0] && !priyaMember[0]) {
      await db.query(
        `INSERT INTO join_requests (organization_id, library_id, branch_id, profile_id, shift_id) VALUES ($1, $2, $3, $4, $5)`,
        [orgId, central.id, central.branchId, priyaId, centralShifts['Morning']]
      );
    }

    // Expenses sent by the librarian this month
    const { rows: hasExp } = await db.query(
      `SELECT 1 FROM expenses WHERE organization_id = $1 AND expense_date >= $2 AND note LIKE '%(demo)%' LIMIT 1`, [orgId, MONTH_START]);
    if (!hasExp[0]) {
      const exp: [string, string, number, string][] = [
        [central.id, 'Electricity', 2400, 'Monthly electricity bill (demo)'],
        [central.id, 'Cleaning', 800, 'Housekeeping (demo)'],
        [central.id, 'Internet', 999, 'Wi-Fi plan (demo)'],
        [central.id, 'Water', 300, 'Drinking water cans (demo)'],
        [gomti.id, 'Electricity', 1800, 'Monthly electricity bill (demo)'],
        [gomti.id, 'Repair', 650, 'Fan repair (demo)'],
      ];
      for (const [lib, cat, amt, note] of exp) {
        await db.query(
          `INSERT INTO expenses (organization_id, library_id, amount, category, note, expense_date, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [orgId, lib, amt, cat, note, MONTH_START <= addDays(TODAY, -2) ? addDays(TODAY, -2) : TODAY, librarianId]
        );
      }
    }

    // Collections this month
    const { rows: hasCol } = await db.query(
      `SELECT 1 FROM payment_transactions WHERE organization_id = $1 AND notes LIKE '%(demo)%' AND payment_date >= $2::date LIMIT 1`, [orgId, MONTH_START]);
    if (!hasCol[0]) {
      await db.query(
        `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount,
           payment_method, status, receipt_number, payment_date, notes, collected_by)
         VALUES ($1, $2, $3, $4, 'membership_fee', 1200, 0, 'upi', 'completed', $5, NOW() - INTERVAL '1 day', 'Full Day fee (demo)', $6)`,
        [rahulMember, ms[0].id, orgId, central.branchId, `RCPDEMO${Date.now()}`, librarianId]
      );
      const { rows: others } = await db.query(
        `SELECT m.id, ms.id AS ms_id FROM members m JOIN memberships ms ON ms.member_id = m.id
         WHERE m.library_id = $1 AND m.id <> $2 AND m.deleted_at IS NULL ORDER BY m.membership_number LIMIT 3`,
        [central.id, rahulMember]
      );
      for (const [i, o] of others.entries()) {
        await db.query(
          `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount,
             payment_method, status, receipt_number, payment_date, notes, collected_by)
           VALUES ($1, $2, $3, $4, 'membership_fee', 600, 0, 'cash', 'completed', $5, NOW() - ($6 || ' days')::interval, 'Monthly fee (demo)', $7)`,
          [o.id, o.ms_id, orgId, central.branchId, `RCPDEMO${Date.now()}${i}`, String(i + 2), librarianId]
        );
      }
    }

    // Complaint, to-dos, notifications for Rahul
    const { rows: hasComplaint } = await db.query('SELECT 1 FROM complaints WHERE profile_id = $1 LIMIT 1', [rahulId]);
    if (!hasComplaint[0]) {
      await db.query(
        `INSERT INTO complaints (organization_id, library_id, branch_id, member_id, profile_id, category, description)
         VALUES ($1, $2, $3, $4, $5, 'AC Not Working', 'The AC near seat S040 is not cooling since yesterday.')`,
        [orgId, central.id, central.branchId, rahulMember, rahulId]
      );
    }
    const { rows: hasTodo } = await db.query('SELECT 1 FROM study_tasks WHERE profile_id = $1 LIMIT 1', [rahulId]);
    if (!hasTodo[0]) {
      for (const [title, done] of [['Revise Polity chapter 3', true], ['Solve 50 maths questions', false], ['Read today\'s newspaper', false]] as const) {
        await db.query('INSERT INTO study_tasks (profile_id, title, is_done) VALUES ($1, $2, $3)', [rahulId, title, done]);
      }
    }
    const { rows: hasNotes } = await db.query(`SELECT 1 FROM notifications WHERE recipient_id = $1 AND data->>'seed' = 'v2' LIMIT 1`, [rahulId]);
    if (!hasNotes[0]) {
      await db.query(
        `INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via) VALUES
         ($1, $2, $3, 'announcement', 'Library closed on Sunday', 'City Central Library will remain closed this Sunday for maintenance.',
          '{"kind":"notice","sender_role":"owner","sender_name":"Admin User","seed":"v2"}', ARRAY['in_app']),
         ($1, $2, $3, 'announcement', 'Keep silence in the reading hall', 'Please keep phones on silent inside the reading hall.',
          '{"kind":"notice","sender_role":"librarian","sender_name":"Neha Verma","seed":"v2"}', ARRAY['in_app'])`,
        [orgId, rahulId, rahulMember]
      );
    }

    await db.query('COMMIT');
    const codes = await pool.query(
      `SELECT l.name, c.code FROM library_join_codes c JOIN libraries l ON l.id = c.library_id WHERE c.is_active AND l.organization_id = $1 ORDER BY l.created_at`, [orgId]);
    logger.info('✓ V2 demo data ready');
    logger.info('  Owner:     9876543210 / Admin@123');
    logger.info('  Librarian: 9876543213 / Manager@123 (City Central Library)');
    logger.info('  Student:   9876500001 / Student@123 (joined, membership ends in 2 days)');
    logger.info('  Student:   9876500002 / Student@123 (pending joining request)');
    for (const c of codes.rows) logger.info(`  Join code ${c.name}: ${c.code}`);
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
    await pool.end();
  }
}

seed().catch((err) => {
  logger.error('V2 seed failed', err);
  process.exit(1);
});
