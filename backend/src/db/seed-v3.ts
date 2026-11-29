/**
 * LivConnect V3 demo data. Safe to run repeatedly: accounts are upserted by mobile number, and the
 * operational demo data (floors, seats, memberships, payments, …) is built once per organization,
 * marked by organizations.settings.seed_version = 'v3'. Older demo rows are kept but superseded
 * (old memberships cancelled, old seats/shifts/plans deactivated) — nothing financial is deleted.
 */
import bcrypt from 'bcryptjs';
import { PoolClient } from 'pg';
import { pool } from './pool';
import { logger } from '../utils/logger';
import { istNow, addDays } from '../utils/time';
import { defaultSettings } from '../routes/auth.routes';

const today = istNow().date;
const d = (offset: number) => addDays(today, offset);
const ts = (offset: number, hhmm: string) => `${d(offset)}T${hhmm}:00+05:30`;

async function upsertProfile(c: PoolClient, p: {
  phone: string; full_name: string; password: string; role: string; organization_id: string | null; email?: string | null;
  education?: string; school_college?: string; course?: string; emergency_contact_name?: string; emergency_contact_phone?: string;
}) {
  const hash = await bcrypt.hash(p.password, 10);
  const { rows } = await c.query('SELECT id, student_code FROM profiles WHERE phone = $1', [p.phone]);
  if (rows[0]) {
    await c.query(
      `UPDATE profiles SET full_name = $2, password_hash = $3, role = $4::user_role, organization_id = $5, is_active = true, deleted_at = NULL,
         email = COALESCE($6, email), education = COALESCE($7, education), school_college = COALESCE($8, school_college), course = COALESCE($9, course),
         emergency_contact_name = COALESCE($10, emergency_contact_name), emergency_contact_phone = COALESCE($11, emergency_contact_phone),
         student_code = CASE WHEN $4::text = 'member' AND student_code IS NULL THEN 'STU-' || lpad(nextval('student_code_seq')::text, 6, '0') ELSE student_code END,
         updated_at = NOW() WHERE id = $1`,
      [rows[0].id, p.full_name, hash, p.role, p.organization_id, p.email ?? null, p.education ?? null, p.school_college ?? null, p.course ?? null,
        p.emergency_contact_name ?? null, p.emergency_contact_phone ?? null]);
    return rows[0].id as string;
  }
  const { rows: ins } = await c.query(
    `INSERT INTO profiles (full_name, phone, email, password_hash, role, organization_id, education, education_level, school_college, course,
       emergency_contact_name, emergency_contact_phone, phone_verified, student_code)
     VALUES ($1,$2,$3,$4,$5::user_role,$6,$7,$7,$8,$9,$10,$11,true, CASE WHEN $5::text = 'member' THEN 'STU-' || lpad(nextval('student_code_seq')::text, 6, '0') END)
     RETURNING id`,
    [p.full_name, p.phone, p.email ?? null, hash, p.role, p.organization_id, p.education ?? null, p.school_college ?? null, p.course ?? null,
      p.emergency_contact_name ?? null, p.emergency_contact_phone ?? null]);
  return ins[0].id as string;
}

async function ensureLibrary(c: PoolClient, org: string, name: string, f: Record<string, any>) {
  const { rows } = await c.query(`SELECT id FROM libraries WHERE organization_id = $1 AND name = $2 ORDER BY created_at LIMIT 1`, [org, name]);
  let id = rows[0]?.id as string | undefined;
  if (!id) {
    const r = await c.query(`INSERT INTO libraries (organization_id, name, code, address) VALUES ($1, $2, $3, $4) RETURNING id`, [org, name, f.library_code, f.address]);
    id = r.rows[0].id as string;
  }
  await c.query(
    `UPDATE libraries SET library_code = $2, description = $3, contact_phone = $4, contact_email = $5, address = $6, city = 'Lucknow', state = 'Uttar Pradesh',
       postal_code = $7, latitude = $8, longitude = $9, attendance_radius_m = 150, opens_at = $10, closes_at = $11, working_days = $12,
       facilities = $13, policies = $14, status = 'active', timing_updated_at = COALESCE(timing_updated_at, NOW()), updated_at = NOW() WHERE id = $1`,
    [id, f.library_code, f.description, f.contact_phone, f.contact_email, f.address, f.postal_code, f.lat, f.lng, f.opens, f.closes,
      f.working_days, f.facilities, f.policies]);
  const b = await c.query(`SELECT id FROM library_branches WHERE library_id = $1 ORDER BY is_main_branch DESC, created_at LIMIT 1`, [id]);
  let branch = b.rows[0]?.id as string | undefined;
  if (!branch) {
    const r = await c.query(`INSERT INTO library_branches (library_id, organization_id, name, code, address, city, is_main_branch, status)
                             VALUES ($1,$2,$3,'MAIN',$4,'Lucknow',true,'active') RETURNING id`, [id, org, `${name} — Main`, f.address]);
    branch = r.rows[0].id as string;
  }
  return { id, branch };
}

async function seedOperationalData(c: PoolClient, org: string, ownerId: string, librarians: { a: string; b: string }) {
  // ── Libraries ──────────────────────────────────────────────────────────
  const A = await ensureLibrary(c, org, 'City Central Library', {
    library_code: 'LIB-001', address: '12 Hazratganj Main Road, Lucknow', postal_code: '226001', lat: 26.8467, lng: 80.9462,
    description: 'A calm, air-conditioned reading centre in the heart of Hazratganj with two study floors.',
    contact_phone: '9876543200', contact_email: 'citycentral@demo.livconnect.in', opens: '06:00', closes: '22:00',
    working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
    facilities: ['AC', 'Wi-Fi', 'CCTV', 'Drinking Water', 'Power Backup', 'Lockers', 'Washroom'],
    policies: 'Keep phones on silent.\nNo food at the desks.\nCarry your student ID.\nSeats are allotted per shift; please use only your seat.',
  });
  const B = await ensureLibrary(c, org, 'Gomti Library', {
    library_code: 'LIB-002', address: 'Vibhuti Khand, Gomti Nagar, Lucknow', postal_code: '226010', lat: 26.8530, lng: 81.0050,
    description: 'A friendly neighbourhood study hall in Gomti Nagar.',
    contact_phone: '9876543201', contact_email: 'gomti@demo.livconnect.in', opens: '06:00', closes: '22:00',
    working_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
    facilities: ['Wi-Fi', 'CCTV', 'Drinking Water', 'Washroom'],
    policies: 'Library is closed on Sundays.\nMaintain silence in the reading hall.',
  });
  await c.query(`DELETE FROM library_holidays WHERE library_id = ANY($1::uuid[]) AND holiday_date >= $2`, [[A.id, B.id], today]);
  await c.query(`INSERT INTO library_holidays (library_id, organization_id, name, holiday_date) VALUES ($1,$3,'Republic Day',$4), ($2,$3,'Republic Day',$4)`,
    [A.id, B.id, org, `${Number(today.slice(0, 4)) + (today.slice(5) > '01-26' ? 1 : 0)}-01-26`]);

  // Supersede older demo data in this organization.
  await c.query(`UPDATE seat_allocations SET is_active = false WHERE organization_id = $1 AND is_active`, [org]);
  await c.query(`UPDATE memberships SET status = 'cancelled', cancel_reason = 'Superseded by V3 demo data', updated_at = NOW()
                 WHERE organization_id = $1 AND status IN ('active','pending')`, [org]);
  await c.query(`UPDATE members SET deleted_at = NOW() WHERE organization_id = $1 AND profile_id IS NULL AND deleted_at IS NULL`, [org]);
  await c.query(`UPDATE seats SET is_active = false, status = 'blocked' WHERE organization_id = $1 AND floor_id IS NULL`, [org]);
  await c.query(`UPDATE join_requests SET status = 'cancelled' WHERE organization_id = $1 AND status = 'pending'`, [org]);
  await c.query(`UPDATE membership_plans SET is_active = false WHERE organization_id = $1`, [org]);
  await c.query(`UPDATE shift_templates SET is_active = false WHERE organization_id = $1`, [org]);
  // Pre-V3 expenses had no approval workflow: treat them as already approved and paid.
  await c.query(`UPDATE expenses SET status = 'approved', payment_status = 'paid', decided_by = $2, decided_at = created_at, paid_at = created_at,
                   owner_remarks = 'Recorded before approvals were introduced', category = lower(category)
                 WHERE organization_id = $1 AND status = 'pending'`, [org, ownerId]);

  // ── Shifts ─────────────────────────────────────────────────────────────
  async function shift(branch: string, name: string, start: string, end: string, price: number, capacity: number, order: number) {
    const { rows } = await c.query(`SELECT id FROM shift_templates WHERE branch_id = $1 AND name = $2 ORDER BY created_at LIMIT 1`, [branch, name]);
    if (rows[0]) {
      await c.query(`UPDATE shift_templates SET start_time = $2, end_time = $3, base_fee = $4, capacity = $5, is_active = true, booking_open = true,
                       is_overnight = false, display_order = $6, applicable_days = ARRAY['monday','tuesday','wednesday','thursday','friday','saturday','sunday']::shift_day[]
                     WHERE id = $1`, [rows[0].id, start, end, price, capacity, order]);
      return rows[0].id as string;
    }
    const r = await c.query(`INSERT INTO shift_templates (branch_id, organization_id, name, start_time, end_time, base_fee, capacity, display_order, booking_open)
                             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true) RETURNING id`, [branch, org, name, start, end, price, capacity, order]);
    return r.rows[0].id as string;
  }
  const sA = {
    morning: await shift(A.branch, 'Morning', '06:00', '10:00', 750, 40, 1),
    day: await shift(A.branch, 'Day', '10:00', '14:00', 800, 40, 2),
    evening: await shift(A.branch, 'Evening', '14:00', '18:00', 850, 40, 3),
    night: await shift(A.branch, 'Night', '18:00', '22:00', 750, 40, 4),
  };
  const sB = {
    morning: await shift(B.branch, 'Morning', '06:00', '14:00', 700, 30, 1),
    evening: await shift(B.branch, 'Evening', '14:00', '22:00', 750, 30, 2),
  };

  // ── Floors & seats ─────────────────────────────────────────────────────
  async function floor(lib: { id: string; branch: string }, name: string, num: number, cap: number, prefix: string, count: number, cat: (i: number) => string) {
    const { rows } = await c.query(
      `INSERT INTO floors (organization_id, library_id, name, floor_number, max_capacity, description)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (library_id, floor_number) DO UPDATE SET name = EXCLUDED.name, max_capacity = EXCLUDED.max_capacity, status = 'active'
       RETURNING id`, [org, lib.id, name, num, cap, `${name} study hall`]);
    const fid = rows[0].id as string;
    const seats: Record<string, string> = {};
    for (let i = 1; i <= count; i++) {
      const no = `${prefix}-${String(i).padStart(2, '0')}`;
      const r = await c.query(
        `INSERT INTO seats (branch_id, organization_id, seat_number, floor, floor_id, category, seat_type, status, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$6,'available',true)
         ON CONFLICT (branch_id, seat_number) DO UPDATE SET floor = EXCLUDED.floor, floor_id = EXCLUDED.floor_id, category = EXCLUDED.category,
           seat_type = EXCLUDED.seat_type, status = 'available', is_active = true
         RETURNING id`, [lib.branch, org, no, num, fid, cat(i)]);
      seats[no] = r.rows[0].id;
    }
    return { id: fid, seats };
  }
  const ground = await floor(A, 'Ground Floor', 0, 20, 'G', 20, i => (i <= 5 ? 'ac' : i >= 18 ? 'window' : 'standard'));
  const first = await floor(A, 'First Floor', 1, 20, 'F', 20, i => (i <= 4 ? 'premium' : 'standard'));
  const gomti = await floor(B, 'Reading Hall', 0, 30, 'A', 30, i => (i % 10 === 0 ? 'window' : 'standard'));
  await c.query(`UPDATE seats SET status = 'maintenance' WHERE id = $1`, [first.seats['F-20']]);
  await c.query(`UPDATE seats SET status = 'blocked' WHERE id = $1`, [ground.seats['G-20']]);
  await c.query(`UPDATE seats SET status = 'reserved' WHERE id = $1`, [gomti.seats['A-30']]);
  const seatsAll = { ...ground.seats, ...first.seats };

  // ── Plans & pricing ────────────────────────────────────────────────────
  async function plan(lib: string, name: string, days: number, fee: number, type: string, order: number) {
    const { rows } = await c.query(`SELECT id FROM membership_plans WHERE library_id = $1 AND name = $2 LIMIT 1`, [lib, name]);
    if (rows[0]) {
      await c.query(`UPDATE membership_plans SET duration_days = $2, base_fee = $3, duration_type = $4, is_active = true, display_order = $5 WHERE id = $1`, [rows[0].id, days, fee, type, order]);
      return rows[0].id as string;
    }
    const r = await c.query(`INSERT INTO membership_plans (library_id, organization_id, name, duration_days, duration_type, base_fee, is_active, display_order)
                             VALUES ($1,$2,$3,$4,$5,$6,true,$7) RETURNING id`, [lib, org, name, days, type, fee, order]);
    return r.rows[0].id as string;
  }
  const pA = { monthly: await plan(A.id, 'Monthly', 30, 800, 'monthly', 1), quarterly: await plan(A.id, 'Quarterly', 90, 2100, 'quarterly', 2),
    half: await plan(A.id, 'Half-yearly', 180, 3900, 'half_yearly', 3), yearly: await plan(A.id, 'Yearly', 365, 7000, 'yearly', 4) };
  const pB = { monthly: await plan(B.id, 'Monthly', 30, 700, 'monthly', 1), quarterly: await plan(B.id, 'Quarterly', 90, 1950, 'quarterly', 2),
    half: await plan(B.id, 'Half-yearly', 180, 3700, 'half_yearly', 3), yearly: await plan(B.id, 'Yearly', 365, 6600, 'yearly', 4) };

  await c.query(`DELETE FROM pricing_rules WHERE organization_id = $1`, [org]);
  const rule = (lib: string, planId: string, price: number, o: { shift?: string; seat?: string; floor?: string; cat?: string; disc?: number; promo?: string; renewal?: boolean; from?: string } = {}) =>
    c.query(`INSERT INTO pricing_rules (organization_id, library_id, floor_id, seat_id, seat_category, shift_id, plan_id, price, discount_pct, promo_label, is_renewal, effective_from, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [org, lib, o.floor ?? null, o.seat ?? null, o.cat ?? null, o.shift ?? null, planId, price, o.disc ?? 0, o.promo ?? null, o.renewal ?? false, o.from ?? d(-60), ownerId]);
  // Library-wide shift prices (monthly)
  await rule(A.id, pA.monthly, 750, { shift: sA.morning }); await rule(A.id, pA.monthly, 800, { shift: sA.day });
  await rule(A.id, pA.monthly, 850, { shift: sA.evening }); await rule(A.id, pA.monthly, 750, { shift: sA.night });
  // Longer plans (any shift)
  await rule(A.id, pA.quarterly, 2100); await rule(A.id, pA.half, 3900); await rule(A.id, pA.yearly, 7000);
  // Category, floor and seat-specific prices
  await rule(A.id, pA.monthly, 950, { cat: 'ac' });
  await rule(A.id, pA.monthly, 820, { floor: first.id });
  await rule(A.id, pA.monthly, 700, { seat: seatsAll['G-01'], shift: sA.morning });
  await rule(A.id, pA.monthly, 900, { seat: seatsAll['G-01'], shift: sA.evening });
  await rule(A.id, pA.monthly, 800, { seat: seatsAll['F-01'], shift: sA.morning });
  // Renewal discount, promotion and a future price change
  await rule(A.id, pA.monthly, 800, { renewal: true, disc: 5, promo: 'Renewal 5% off' });
  await rule(A.id, pA.quarterly, 2100, { disc: 10, promo: 'Festive offer', from: d(-10) });
  await rule(A.id, pA.monthly, 900, { shift: sA.evening, from: d(30) });
  await rule(B.id, pB.monthly, 700, { shift: sB.morning }); await rule(B.id, pB.monthly, 750, { shift: sB.evening });
  await rule(B.id, pB.quarterly, 1950); await rule(B.id, pB.half, 3700); await rule(B.id, pB.yearly, 6600);

  // ── Students ───────────────────────────────────────────────────────────
  const pass = 'Student@123';
  const S = async (phone: string, name: string, extra: Record<string, string> = {}) =>
    upsertProfile(c, { phone, full_name: name, password: pass, role: 'member', organization_id: null, email: `${name.split(' ')[0]!.toLowerCase()}.student@demo.livconnect.in`, ...extra });
  const st = {
    rahul: await S('9876500001', 'Rahul Sharma', { education: 'Graduate', school_college: 'Lucknow University', course: 'B.Sc. Mathematics', emergency_contact_name: 'Suresh Sharma', emergency_contact_phone: '9811111111' }),
    priya: await S('9876500002', 'Priya Verma', { education: 'Post Graduate', school_college: 'Amity University', course: 'MBA', emergency_contact_name: 'Anita Verma', emergency_contact_phone: '9822222222' }),
    ankit: await S('9876500003', 'Ankit Yadav', { education: '12th', school_college: 'City Montessori School', course: 'JEE preparation' }),
    sneha: await S('9876500004', 'Sneha Gupta', { education: 'Graduate', school_college: 'IT College', course: 'UPSC preparation' }),
    amit: await S('9876500005', 'Amit Singh'), pooja: await S('9876500006', 'Pooja Mehta'), ravi: await S('9876500007', 'Ravi Kumar'),
    kavya: await S('9876500008', 'Kavya Nair'), deepak: await S('9876500009', 'Deepak Joshi'), sana: await S('9876500010', 'Sana Khan'),
    vikas: await S('9876500011', 'Vikas Yadav'), meera: await S('9876500012', 'Meera Iyer'), rohit: await S('9876500013', 'Rohit Verma'),
    anjali: await S('9876500014', 'Anjali Tiwari'), karan: await S('9876500015', 'Karan Malhotra'), nisha: await S('9876500016', 'Nisha Pandey'),
  };

  let memberSeq = 0;
  async function member(profileId: string, lib: { id: string; branch: string }, phone: string, name: string, code: string, regOffset: number, status = 'active') {
    const { rows } = await c.query(`SELECT id FROM members WHERE profile_id = $1 AND library_id = $2 LIMIT 1`, [profileId, lib.id]);
    if (rows[0]) {
      await c.query(`UPDATE members SET deleted_at = NULL, status = $2, full_name = $3, registration_date = $4 WHERE id = $1`, [rows[0].id, status, name, d(regOffset)]);
      return rows[0].id as string;
    }
    memberSeq++;
    const r = await c.query(
      `INSERT INTO members (profile_id, organization_id, library_id, branch_id, membership_number, full_name, phone, email, status, registration_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [profileId, org, lib.id, lib.branch, `${code}-${Date.now().toString().slice(-5)}${memberSeq}`, name, phone, `${name.split(' ')[0]!.toLowerCase()}.student@demo.livconnect.in`, status, d(regOffset)]);
    return r.rows[0].id as string;
  }

  type Enroll = {
    profile: string; name: string; phone: string; lib: typeof A; seat: string; shift: string; plan: string; fee: number; startOffset: number; days: number;
    paid: number[]; method?: string; librarian: string; status?: 'active' | 'expired' | 'suspended'; code: string;
  };
  let receiptN = 0;
  async function enroll(e: Enroll) {
    const memberId = await member(e.profile, e.lib, e.phone, e.name, e.code, e.startOffset - 2, e.status === 'suspended' ? 'suspended' : 'active');
    const start = d(e.startOffset); const end = addDays(start, e.days - 1);
    const { rows: br } = await c.query(
      `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, profile_id, member_id, status,
         decided_by, decided_at, approved_seat_id, approved_price, created_at)
       VALUES ($1,$2,(SELECT floor_id FROM seats WHERE id = $3),$3,$4,$5,$6,$7,$8,$9,'approved',$10,$11::timestamptz,$3,$7,$11::timestamptz - INTERVAL '1 day') RETURNING id`,
      [org, e.lib.id, e.seat, e.shift, e.plan, e.days, e.fee, e.profile, memberId, e.librarian, `${start}T10:00:00+05:30`]);
    const status = e.status === 'expired' ? 'expired' : e.status === 'suspended' ? 'suspended' : 'active';
    const { rows: ms } = await c.query(
      `INSERT INTO memberships (member_id, plan_id, shift_template_id, seat_id, organization_id, branch_id, start_date, end_date, fee_amount, agreed_fee,
         status, booking_request_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10::membership_status,$11,$12) RETURNING id, membership_no`,
      [memberId, e.plan, e.shift, e.seat, org, e.lib.branch, start, end, e.fee, status, br[0].id, e.librarian]);
    await c.query(`UPDATE booking_requests SET membership_id = $2 WHERE id = $1`, [br[0].id, ms[0].id]);
    await c.query(
      `INSERT INTO seat_allocations (membership_id, seat_id, shift_template_id, member_id, organization_id, branch_id, start_date, end_date, is_active, allocated_by, allocated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz)`,
      [ms[0].id, e.seat, e.shift, memberId, org, e.lib.branch, start, end, e.status !== 'expired', e.librarian, `${start}T10:00:00+05:30`]);
    const { rows: fr } = await c.query(
      `INSERT INTO fee_records (organization_id, library_id, membership_id, member_id, description, amount_due, due_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [org, e.lib.id, ms[0].id, memberId, `Membership fee (${e.days} days)`, e.fee, start]);
    for (const [i, amt] of e.paid.entries()) {
      receiptN++;
      await c.query(
        `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount, payment_method,
           status, receipt_number, payment_date, collected_by, fee_record_id, remarks)
         VALUES ($1,$2,$3,$4,'membership_fee',$5,0,$6::payment_method,'completed','RCP-' || lpad(nextval('receipt_no_seq')::text, 6, '0'),$7::timestamptz,$8,$9,$10)`,
        [memberId, ms[0].id, org, e.lib.branch, amt, i === 0 ? (e.method ?? 'cash') : 'upi', `${addDays(start, i * 7)}T11:${String(10 + receiptN).slice(-2)}:00+05:30`,
          e.librarian, fr[0].id, i === 0 ? 'First instalment' : 'Balance payment']);
    }
    return { memberId, membershipId: ms[0].id as string, feeRecordId: fr[0].id as string, start, end };
  }

  const LA = librarians.a, LB = librarians.b;
  const rahul = await enroll({ profile: st.rahul, name: 'Rahul Sharma', phone: '9876500001', lib: A, seat: seatsAll['G-05']!, shift: sA.morning, plan: pA.monthly, fee: 950, startOffset: -27, days: 30, paid: [400], librarian: LA, code: 'CCL' });
  const priya = await enroll({ profile: st.priya, name: 'Priya Verma', phone: '9876500002', lib: A, seat: seatsAll['F-03']!, shift: sA.evening, plan: pA.quarterly, fee: 1890, startOffset: -20, days: 90, paid: [1890], method: 'upi', librarian: LA, code: 'CCL' });
  const amit = await enroll({ profile: st.amit, name: 'Amit Singh', phone: '9876500005', lib: A, seat: seatsAll['G-01']!, shift: sA.morning, plan: pA.monthly, fee: 700, startOffset: -10, days: 30, paid: [750], librarian: LA, code: 'CCL' });
  await enroll({ profile: st.pooja, name: 'Pooja Mehta', phone: '9876500006', lib: A, seat: seatsAll['G-01']!, shift: sA.evening, plan: pA.monthly, fee: 900, startOffset: -12, days: 30, paid: [900], librarian: LA, code: 'CCL' });
  await enroll({ profile: st.ravi, name: 'Ravi Kumar', phone: '9876500007', lib: A, seat: seatsAll['G-08']!, shift: sA.day, plan: pA.monthly, fee: 800, startOffset: -25, days: 30, paid: [], librarian: LA, code: 'CCL' });
  await enroll({ profile: st.kavya, name: 'Kavya Nair', phone: '9876500008', lib: A, seat: seatsAll['F-01']!, shift: sA.morning, plan: pA.monthly, fee: 800, startOffset: -15, days: 30, paid: [500, 300], librarian: LA, code: 'CCL' });
  await enroll({ profile: st.deepak, name: 'Deepak Joshi', phone: '9876500009', lib: A, seat: seatsAll['F-06']!, shift: sA.night, plan: pA.half, fee: 3900, startOffset: -40, days: 180, paid: [2000], librarian: LA, code: 'CCL' });
  await enroll({ profile: st.sana, name: 'Sana Khan', phone: '9876500010', lib: A, seat: seatsAll['G-12']!, shift: sA.evening, plan: pA.monthly, fee: 850, startOffset: -35, days: 30, paid: [850], librarian: LA, status: 'expired', code: 'CCL' });
  await enroll({ profile: st.meera, name: 'Meera Iyer', phone: '9876500012', lib: A, seat: seatsAll['F-10']!, shift: sA.day, plan: pA.monthly, fee: 820, startOffset: -8, days: 30, paid: [820], librarian: LA, status: 'suspended', code: 'CCL' });
  await enroll({ profile: st.rohit, name: 'Rohit Verma', phone: '9876500013', lib: B, seat: gomti.seats['A-01']!, shift: sB.morning, plan: pB.monthly, fee: 700, startOffset: -5, days: 30, paid: [700], librarian: LB, code: 'GOM' });
  await enroll({ profile: st.anjali, name: 'Anjali Tiwari', phone: '9876500014', lib: B, seat: gomti.seats['A-05']!, shift: sB.evening, plan: pB.quarterly, fee: 1950, startOffset: -30, days: 90, paid: [1000], librarian: LB, code: 'GOM' });
  await enroll({ profile: st.karan, name: 'Karan Malhotra', phone: '9876500015', lib: B, seat: gomti.seats['A-01']!, shift: sB.evening, plan: pB.monthly, fee: 750, startOffset: -24, days: 30, paid: [750], librarian: LB, code: 'GOM' });
  await enroll({ profile: st.nisha, name: 'Nisha Pandey', phone: '9876500016', lib: B, seat: gomti.seats['A-12']!, shift: sB.morning, plan: pB.monthly, fee: 700, startOffset: -2, days: 30, paid: [], librarian: LB, code: 'GOM' });

  // A refund: Amit paid ₹750 against a ₹700 fee.
  await c.query(
    `INSERT INTO payment_transactions (member_id, membership_id, organization_id, branch_id, transaction_type, amount, discount_amount, payment_method,
       status, receipt_number, payment_date, collected_by, fee_record_id, remarks)
     VALUES ($1,$2,$3,$4,'refund',50,0,'cash','completed','RCP-' || lpad(nextval('receipt_no_seq')::text, 6, '0'),$5::timestamptz,$6,$7,'Excess amount returned')`,
    [amit.memberId, amit.membershipId, org, A.branch, ts(-9, '12:30'), LA, amit.feeRecordId]);

  // Booking requests: pending (Ankit), rejected (Vikas), cancelled (Sneha), and Rahul's renewal request.
  const ankitMember = null;
  await c.query(
    `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, profile_id, member_id, remarks, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,30,800,$7,$8,'I prefer a seat near the window if possible.','pending',NOW() - INTERVAL '3 hours')`,
    [org, A.id, ground.id, seatsAll['G-10'], sA.day, pA.monthly, st.ankit, ankitMember]);
  await c.query(
    `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, profile_id, status, decision_reason, decided_by, decided_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,30,950,$7,'rejected','This AC seat is kept for long-term members. Please choose another seat.',$8,NOW() - INTERVAL '2 days',NOW() - INTERVAL '3 days')`,
    [org, A.id, ground.id, seatsAll['G-03'], sA.night, pA.monthly, st.vikas, LA]);
  await c.query(
    `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, profile_id, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,30,700,$7,'cancelled',NOW() - INTERVAL '5 days')`,
    [org, B.id, gomti.id, gomti.seats['A-20'], sB.morning, pB.monthly, st.sneha]);
  await c.query(
    `INSERT INTO booking_requests (organization_id, library_id, floor_id, seat_id, shift_id, plan_id, duration_days, price, kind, membership_id, profile_id, member_id, remarks, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,30,950,'renewal',$7,$8,$9,'Please renew my seat for next month.','pending',NOW() - INTERVAL '1 hour')`,
    [org, A.id, ground.id, seatsAll['G-05'], sA.morning, pA.monthly, rahul.membershipId, st.rahul, rahul.memberId]);

  // ── Attendance ─────────────────────────────────────────────────────────
  async function attend(memberId: string, membershipId: string, shiftId: string, branch: string, offsets: number[], hhmm: string, lat: number, lng: number) {
    for (const off of offsets) {
      await c.query(
        `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, organization_id, branch_id, attendance_date, check_in_time, status,
           check_in_method, verification, latitude, longitude, distance_m, accuracy_m)
         VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,'present','location','gps_verified',$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
        [memberId, membershipId, shiftId, org, branch, d(off), ts(off, hhmm), lat + 0.0002, lng + 0.0001, 25 + (off % 5) * 7, 12 + (off % 3) * 4]);
    }
  }
  await attend(rahul.memberId, rahul.membershipId, sA.morning, A.branch, [-1, -2, -3, -5, -6, -7, -9, -10, -12], '06:12', 26.8467, 80.9462);
  await attend(priya.memberId, priya.membershipId, sA.evening, A.branch, [0, -1, -2, -4, -5, -8], '14:05', 26.8467, 80.9462);
  await attend(amit.memberId, amit.membershipId, sA.morning, A.branch, [0, -1, -3, -4], '06:20', 26.8467, 80.9462);
  // A failed GPS attempt (too far) and a manual entry by the librarian.
  await c.query(
    `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, organization_id, branch_id, attendance_date, check_in_time, status,
       check_in_method, verification, latitude, longitude, distance_m, accuracy_m, failure_reason)
     VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,'absent','location','gps_failed',26.8551,80.9710,2650,18,'You are 2650 m from the library (allowed 150 m)')`,
    [rahul.memberId, rahul.membershipId, sA.morning, org, A.branch, d(-4), ts(-4, '06:40')]);
  await c.query(
    `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, organization_id, branch_id, attendance_date, check_in_time, status,
       check_in_method, verification, correction_reason, corrected_by, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,'present','manual','manual','Phone GPS not working — marked at desk',$8,$8) ON CONFLICT DO NOTHING`,
    [rahul.memberId, rahul.membershipId, sA.morning, org, A.branch, d(-4), ts(-4, '06:45'), LA]);

  // ── Expenses (every status) ────────────────────────────────────────────
  const exp = (lib: string, by: string, title: string, cat: string, amt: number, off: number, status: string, pay: string, remarks: string | null = null) =>
    c.query(`INSERT INTO expenses (organization_id, library_id, amount, category, note, expense_date, created_by, submitted_by, title, description, status, payment_status,
               owner_remarks, decided_by, decided_at, paid_at, created_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$5,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [org, lib, amt, cat, title, d(off), by, `${title} for ${d(off).slice(0, 7)}`, status, pay, remarks,
        status === 'pending' ? null : ownerId, status === 'pending' ? null : ts(off + 1, '18:00'), pay === 'paid' ? ts(off + 2, '12:00') : null, ts(off, '17:00')]);
  await exp(A.id, LA, 'Electricity bill', 'electricity', 6200, -18, 'approved', 'paid');
  await exp(A.id, LA, 'Internet plan', 'internet', 999, -15, 'approved', 'paid');
  await exp(A.id, LA, 'AC servicing', 'maintenance', 2400, -6, 'approved', 'unpaid', 'Approved — pay the vendor this week.');
  await exp(A.id, LA, 'New chairs (4)', 'furniture', 8800, -3, 'rejected', 'unpaid', 'Please get two more quotations first.');
  await exp(A.id, LA, 'Cleaning supplies', 'cleaning', 650, -1, 'pending', 'unpaid');
  await exp(B.id, LB, 'Water cans', 'other', 480, -2, 'pending', 'unpaid');
  await exp(B.id, LB, 'Fan repair', 'repair', 750, -9, 'approved', 'paid');

  // ── Complaints (every status) with responses ───────────────────────────
  async function complaint(memberId: string, profileId: string, lib: typeof A, cat: string, title: string, desc: string, priority: string, status: string, offset: number,
    responses: [string, string, string][] = []) {
    const { rows } = await c.query(
      `INSERT INTO complaints (organization_id, library_id, branch_id, member_id, profile_id, category, title, description, priority, status, escalated_at, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::timestamptz,$12::timestamptz) RETURNING id`,
      [org, lib.id, lib.branch, memberId, profileId, cat, title, desc, priority, status, status === 'escalated' ? ts(offset + 1, '10:00') : null, ts(offset, '09:30')]);
    for (const [who, role, msg] of responses) {
      await c.query(`INSERT INTO complaint_responses (complaint_id, author_id, author_role, message, created_at) VALUES ($1,$2,$3,$4,$5::timestamptz)`,
        [rows[0].id, who, role, msg, ts(offset, '15:00')]);
    }
  }
  await complaint(rahul.memberId, st.rahul, A, 'electricity', 'AC not cooling near G-05', 'The AC near seat G-05 is not cooling since yesterday morning.', 'high', 'in_progress', -2,
    [[LA, 'librarian', 'Technician is scheduled for tomorrow 9 AM.']]);
  await complaint(priya.memberId, st.priya, A, 'wifi', 'Wi-Fi drops in the evening', 'Wi-Fi disconnects every 15 minutes during the evening shift.', 'medium', 'resolved', -6,
    [[LA, 'librarian', 'Router restarted and firmware updated.'], [st.priya, 'student', 'Working fine now, thank you!']]);
  await complaint(amit.memberId, st.amit, A, 'noise', 'Noise from the corridor', 'Group discussions in the corridor are disturbing the ground floor.', 'low', 'open', -1);
  await complaint(rahul.memberId, st.rahul, A, 'washroom', 'Washroom not cleaned', 'The ground floor washroom was not cleaned for two days.', 'urgent', 'escalated', -3,
    [[LA, 'librarian', 'Escalated to the owner — cleaning staff issue.']]);

  // ── Announcements (one scheduled for tomorrow) ─────────────────────────
  await c.query(`DELETE FROM announcements WHERE organization_id = $1`, [org]);
  await c.query(
    `INSERT INTO announcements (organization_id, title, message, library_ids, audience, starts_at, created_by, created_by_role, created_at)
     VALUES ($1,'Welcome to LivConnect','Mark your attendance from the app when you reach the library. Your seat, shift and fees are all in one place now.',NULL,'students',NOW() - INTERVAL '2 days',$2,'owner',NOW() - INTERVAL '2 days'),
            ($1,'Library closed on Republic Day','Both libraries will remain closed on 26 January.',NULL,'both',NOW() - INTERVAL '1 day',$2,'owner',NOW() - INTERVAL '1 day'),
            ($1,'Monthly staff meeting','All librarians: meeting on Saturday at 5 PM at City Central.',NULL,'librarians',NOW() - INTERVAL '6 hours',$2,'owner',NOW() - INTERVAL '6 hours'),
            ($1,'Extended hours during exams','From next week City Central will stay open until 11 PM.',ARRAY[$3::uuid],'students',$4::timestamptz,$2,'owner',NOW())`,
    [org, ownerId, A.id, ts(1, '09:00')]);
  await c.query(
    `INSERT INTO announcements (organization_id, title, message, library_ids, audience, shift_id, starts_at, created_by, created_by_role)
     VALUES ($1,'Morning shift: seat rearrangement','Morning shift students: seats G-01 to G-05 will be cleaned at 6 AM tomorrow, please start at 6:15.',ARRAY[$2::uuid],'students',$3,NOW() - INTERVAL '3 hours',$4,'librarian')`,
    [org, A.id, sA.morning, LA]);

  // ── Notifications for key events ───────────────────────────────────────
  const note = (to: string, member: string | null, type: string, title: string, body: string, kind: string, off: number, read = false) =>
    c.query(`INSERT INTO notifications (organization_id, recipient_id, member_id, type, title, body, data, sent_via, is_read, created_at)
             VALUES ($1,$2,$3,$4::notification_type,$5,$6,$7,ARRAY['in_app'],$8,$9::timestamptz)`,
      [org, to, member, type, title, body, JSON.stringify({ kind }), read, ts(off, '10:05')]);
  await note(st.rahul, rahul.memberId, 'booking', 'Booking approved', 'Seat G-05 · Morning (6–10 AM) at City Central Library is confirmed.', 'booking_approved', -27, true);
  await note(st.rahul, rahul.memberId, 'payment', 'Payment received', '₹400 received in cash. Remaining balance ₹550.', 'payment_confirmation', -27, true);
  await note(st.rahul, rahul.memberId, 'payment_due', 'Payment reminder', 'You have ₹550 pending for your membership. Please pay at the library desk.', 'payment_reminder', -3);
  await note(st.rahul, rahul.memberId, 'membership_expiry', 'Membership ending soon', 'Your membership ends in 2 days. Request a renewal to keep seat G-05.', 'membership_expiry', 0);
  await note(st.priya, priya.memberId, 'complaint', 'Complaint resolved', 'Your complaint "Wi-Fi drops in the evening" was marked resolved.', 'complaint_response', -5);
  await note(st.vikas, null, 'booking', 'Booking request rejected', 'Your request for seat G-03 was rejected: This AC seat is kept for long-term members.', 'booking_rejected', -2);
  await note(LA, null, 'booking', 'New booking request', 'Ankit Yadav requested seat G-10 · Day shift.', 'booking_request', 0);
  await note(LA, null, 'expense', 'Expense rejected: New chairs (4)', 'Please get two more quotations first.', 'expense_decision', -2);

  // ── To-do & notes (Rahul) ──────────────────────────────────────────────
  await c.query(`DELETE FROM study_tasks WHERE profile_id = $1`, [st.rahul]);
  await c.query(`DELETE FROM student_notes WHERE profile_id = $1`, [st.rahul]);
  await c.query(
    `INSERT INTO study_tasks (profile_id, title, description, subject, due_date, priority, is_done, reminder_at) VALUES
       ($1,'Revise integration formulas','Chapter 7 exercises 1–20','Mathematics',$2,'high',false,$5::timestamptz),
       ($1,'Physics mock test','Full-length test, 3 hours','Physics',$3,'medium',false,NULL),
       ($1,'Read newspaper editorial','The Hindu — opinion page','General Studies',$2,'low',true,NULL),
       ($1,'Chemistry notes: organic','Make short notes for reactions','Chemistry',$4,'medium',false,NULL)`,
    [st.rahul, today, d(2), d(-1), ts(0, '18:00')]);
  await c.query(`INSERT INTO student_notes (profile_id, title, body) VALUES ($1,'Exam plan','Maths daily 2 hrs, Physics alternate days, mock test every Sunday.'),
                 ($1,'Useful formulas','sin²x + cos²x = 1\n∫ eˣ dx = eˣ + C')`, [st.rahul]);

  // ── Support requests ───────────────────────────────────────────────────
  await c.query(`DELETE FROM support_requests WHERE profile_id = ANY($1::uuid[])`, [[ownerId, LA, st.rahul]]);
  await c.query(
    `INSERT INTO support_requests (organization_id, library_id, profile_id, role, type, subject, message, status, response, created_at) VALUES
       ($1,NULL,$2,'library_owner','technical','Excel export shows ₹ symbol oddly','When I open the collection export in an old Excel version the rupee sign looks broken.','open',NULL,NOW() - INTERVAL '1 day'),
       ($1,$3,$4,'librarian','contact_owner','Need a second printer','Receipts queue up during the morning rush; a second printer would help.','open',NULL,NOW() - INTERVAL '5 hours'),
       ($1,$3,$5,'member','feedback','Love the new app','Marking attendance with GPS is so easy now!','closed','Thank you, Rahul!',NOW() - INTERVAL '4 days')`,
    [org, ownerId, A.id, LA, st.rahul]);

  // ── Activity log sample (the API writes these automatically from now on) ──
  const log = (user: string, role: string, action: string, type: string, lib: string, nv: object, off: number) =>
    c.query(`INSERT INTO audit_logs (organization_id, user_id, role, action, resource_type, library_id, new_values, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz)`,
      [org, user, role, action, type, lib, JSON.stringify(nv), ts(off, '11:00')]);
  await log(st.ankit, 'member', 'booking.created', 'booking_request', A.id, { student_name: 'Ankit Yadav', seat: 'G-10', shift: 'Day' }, 0);
  await log(LA, 'librarian', 'booking.approved', 'booking_request', A.id, { student_name: 'Amit Singh', seat: 'G-01', price: 700 }, -10);
  await log(LA, 'librarian', 'payment.recorded', 'payment', A.id, { student_name: 'Rahul Sharma', amount: 400, method: 'cash' }, -27);
  await log(LA, 'librarian', 'expense.submitted', 'expense', A.id, { title: 'Cleaning supplies', amount: 650 }, -1);
  await log(ownerId, 'library_owner', 'expense.rejected', 'expense', A.id, { title: 'New chairs (4)', amount: 8800 }, -2);
  await log(st.rahul, 'member', 'complaint.created', 'complaint', A.id, { title: 'Washroom not cleaned' }, -3);
  await log(LB, 'librarian', 'student.registered', 'student', B.id, { student_name: 'Nisha Pandey' }, -2);

  return { A, B };
}

async function main() {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    // Founders (no organization)
    await upsertProfile(c, { phone: '9000000001', full_name: 'Founder', password: 'Founder@123', role: 'super_admin', organization_id: null, email: 'founder@nxra.in' });
    await upsertProfile(c, { phone: '9000000002', full_name: 'Co-Founder', password: 'Founder@123', role: 'super_admin', organization_id: null, email: 'cofounder@nxra.in' });

    // Owner + business
    const { rows: own } = await c.query(`SELECT organization_id FROM profiles WHERE phone = '9876543210'`);
    let org = own[0]?.organization_id as string | undefined;
    if (!org) {
      const r = await c.query(`INSERT INTO organizations (name, slug) VALUES ('Demo Library Group', 'demo-library-group-' || extract(epoch from now())::bigint) RETURNING id`);
      org = r.rows[0].id as string;
    }
    const { rows: orgRow } = await c.query(`SELECT settings FROM organizations WHERE id = $1`, [org]);
    const settings = { ...defaultSettings('Demo Library Group'), ...(orgRow[0]?.settings ?? {}) };
    await c.query(`UPDATE organizations SET name = 'Demo Library Group', status = 'active', settings = $2 WHERE id = $1`, [org, JSON.stringify({ ...settings, business_name: 'Demo Library Group', business_phone: '9876543210', business_email: 'owner@demo.livconnect.in', business_address: 'Hazratganj, Lucknow' })]);
    const ownerId = await upsertProfile(c, { phone: '9876543210', full_name: 'Admin User', password: 'Admin@123', role: 'library_owner', organization_id: org, email: 'admin@demo.com' });

    // Librarians
    const LA = await upsertProfile(c, { phone: '9876543213', full_name: 'Neha Verma', password: 'Manager@123', role: 'librarian', organization_id: org, email: 'neha.librarian@demo.livconnect.in' });
    const LB = await upsertProfile(c, { phone: '9876543214', full_name: 'Arjun Mishra', password: 'Manager@123', role: 'librarian', organization_id: org, email: 'arjun.librarian@demo.livconnect.in' });

    const seeded = settings.seed_version === 'v3';
    let libs: { A: { id: string }; B: { id: string } } | null = null;
    if (!seeded) {
      libs = await seedOperationalData(c, org, ownerId, { a: LA, b: LB });
      await c.query(`UPDATE organizations SET settings = settings || '{"seed_version":"v3"}'::jsonb WHERE id = $1`, [org]);
    } else {
      const { rows } = await c.query(`SELECT id, name FROM libraries WHERE organization_id = $1 AND name IN ('City Central Library','Gomti Library')`, [org]);
      libs = { A: rows.find((r: any) => r.name === 'City Central Library'), B: rows.find((r: any) => r.name === 'Gomti Library') };
    }
    // Librarian assignments (staff_members), upserted every run.
    for (const [pid, lib, name, phone, emp] of [[LA, libs!.A.id, 'Neha Verma', '9876543213', 'EMP-101'], [LB, libs!.B.id, 'Arjun Mishra', '9876543214', 'EMP-102']] as const) {
      const { rows } = await c.query(`SELECT id FROM staff_members WHERE profile_id = $1 ORDER BY created_at LIMIT 1`, [pid]);
      if (rows[0]) {
        await c.query(`UPDATE staff_members SET library_id = $2, organization_id = $3, is_active = true, role = 'librarian', employee_id = $4 WHERE id = $1`, [rows[0].id, lib, org, emp]);
        await c.query(`UPDATE staff_members SET is_active = false WHERE profile_id = $1 AND id <> $2`, [pid, rows[0].id]);
      } else {
        await c.query(`INSERT INTO staff_members (profile_id, organization_id, library_id, employee_id, full_name, phone, role, join_date, is_active)
                       VALUES ($1,$2,$3,$4,$5,$6,'librarian',$7,true)`, [pid, org, lib, emp, name, phone, d(-90)]);
      }
    }
    await c.query('COMMIT');
    logger.info(seeded ? 'V3 demo data already present — accounts refreshed' : 'V3 demo data created');
    logger.info('Founders: 9000000001 / 9000000002 (Founder@123) · Owner: 9876543210 (Admin@123) · Librarians: 9876543213 City Central, 9876543214 Gomti (Manager@123) · Students: 9876500001–9876500016 (Student@123)');
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  } finally {
    c.release();
    await pool.end();
  }
}

main().catch((err) => { logger.error('Seed V3 failed', { error: err.message, stack: err.stack }); process.exit(1); });
