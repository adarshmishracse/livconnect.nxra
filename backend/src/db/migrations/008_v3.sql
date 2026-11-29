-- V3 scope (user spec "Library_Management_System_Concise_Panel_Wise", 2026-11-23).
-- Additive and idempotent: no data is dropped.

-- ── Profiles ─────────────────────────────────────────────────────────────
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS student_code TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS education TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS school_college TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS course TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_student_code_unique ON profiles (student_code) WHERE student_code IS NOT NULL;
CREATE SEQUENCE IF NOT EXISTS student_code_seq START 1;

-- Students and founders have no organization; notifications to them must still be possible.
ALTER TABLE notifications ALTER COLUMN organization_id DROP NOT NULL;

-- ── Libraries ────────────────────────────────────────────────────────────
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS library_code TEXT;
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS photos TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS working_days TEXT[] NOT NULL DEFAULT ARRAY['monday','tuesday','wednesday','thursday','friday','saturday'];
CREATE UNIQUE INDEX IF NOT EXISTS libraries_code_unique ON libraries (organization_id, library_code) WHERE library_code IS NOT NULL;

-- ── Floors & seats ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS floors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  floor_number INTEGER NOT NULL,
  description TEXT,
  max_capacity INTEGER CHECK (max_capacity IS NULL OR max_capacity >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (library_id, floor_number)
);
ALTER TABLE seats ADD COLUMN IF NOT EXISTS floor_id UUID REFERENCES floors(id) ON DELETE SET NULL;
ALTER TABLE seats ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'standard';
DO $$ BEGIN
  ALTER TABLE seats ADD CONSTRAINT seats_category_chk CHECK (category IN ('standard', 'premium', 'ac', 'cabin', 'window'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_seats_floor ON seats (floor_id);

-- ── Shifts ───────────────────────────────────────────────────────────────
ALTER TABLE shift_templates ADD COLUMN IF NOT EXISTS booking_open BOOLEAN NOT NULL DEFAULT true;

-- ── Pricing ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  floor_id UUID REFERENCES floors(id) ON DELETE CASCADE,
  seat_id UUID REFERENCES seats(id) ON DELETE CASCADE,
  seat_category TEXT,
  shift_id UUID REFERENCES shift_templates(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES membership_plans(id) ON DELETE CASCADE,
  price NUMERIC(10,2) NOT NULL CHECK (price > 0),
  discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct < 100),
  promo_label TEXT,
  is_renewal BOOLEAN NOT NULL DEFAULT false,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_library ON pricing_rules (library_id, plan_id) WHERE status = 'active';

-- ── Booking requests ─────────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS booking_no_seq START 1;
CREATE TABLE IF NOT EXISTS booking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no TEXT NOT NULL UNIQUE DEFAULT ('BR-' || lpad(nextval('booking_no_seq')::text, 6, '0')),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  floor_id UUID REFERENCES floors(id) ON DELETE SET NULL,
  seat_id UUID REFERENCES seats(id) ON DELETE SET NULL,
  shift_id UUID NOT NULL REFERENCES shift_templates(id),
  plan_id UUID NOT NULL REFERENCES membership_plans(id),
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  kind TEXT NOT NULL DEFAULT 'new' CHECK (kind IN ('new', 'renewal')),
  membership_id UUID REFERENCES memberships(id) ON DELETE SET NULL,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  remarks TEXT CHECK (remarks IS NULL OR length(remarks) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'expired')),
  decision_reason TEXT,
  decided_by UUID REFERENCES profiles(id),
  decided_at TIMESTAMPTZ,
  approved_seat_id UUID REFERENCES seats(id) ON DELETE SET NULL,
  approved_price NUMERIC(10,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_requests_library_status ON booking_requests (library_id, status);
CREATE INDEX IF NOT EXISTS idx_booking_requests_profile ON booking_requests (profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS booking_requests_one_pending ON booking_requests (profile_id, library_id, kind) WHERE status = 'pending';

-- ── Memberships & fees ───────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS membership_no_seq START 1;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS membership_no TEXT;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS booking_request_id UUID REFERENCES booking_requests(id) ON DELETE SET NULL;
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS agreed_fee NUMERIC(10,2);
ALTER TABLE memberships ADD COLUMN IF NOT EXISTS cancel_reason TEXT;
UPDATE memberships SET membership_no = 'MEM-' || lpad(nextval('membership_no_seq')::text, 6, '0') WHERE membership_no IS NULL;
ALTER TABLE memberships ALTER COLUMN membership_no SET DEFAULT ('MEM-' || lpad(nextval('membership_no_seq')::text, 6, '0'));
CREATE UNIQUE INDEX IF NOT EXISTS memberships_no_unique ON memberships (membership_no);
UPDATE memberships SET agreed_fee = COALESCE(total_amount, fee_amount - COALESCE(discount_amount, 0)) WHERE agreed_fee IS NULL;

CREATE TABLE IF NOT EXISTS fee_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  membership_id UUID REFERENCES memberships(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount_due NUMERIC(10,2) NOT NULL CHECK (amount_due >= 0),
  due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fee_records_member ON fee_records (member_id);
CREATE INDEX IF NOT EXISTS idx_fee_records_library ON fee_records (library_id);

CREATE SEQUENCE IF NOT EXISTS receipt_no_seq START 1;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS fee_record_id UUID REFERENCES fee_records(id) ON DELETE SET NULL;
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS remarks TEXT;
CREATE INDEX IF NOT EXISTS idx_payments_fee_record ON payment_transactions (fee_record_id);

-- ── Expenses (approval workflow) ─────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS expense_no_seq START 1;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS expense_no TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS bill_url TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS remarks TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS owner_remarks TEXT;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES profiles(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES profiles(id);
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
UPDATE expenses SET expense_no = 'EXP-' || lpad(nextval('expense_no_seq')::text, 6, '0') WHERE expense_no IS NULL;
ALTER TABLE expenses ALTER COLUMN expense_no SET DEFAULT ('EXP-' || lpad(nextval('expense_no_seq')::text, 6, '0'));
UPDATE expenses SET title = initcap(replace(category, '_', ' ')) WHERE title IS NULL;
UPDATE expenses SET submitted_by = created_by WHERE submitted_by IS NULL;
DO $$ BEGIN
  ALTER TABLE expenses ADD CONSTRAINT expenses_status_chk CHECK (status IN ('pending', 'approved', 'rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE expenses ADD CONSTRAINT expenses_payment_status_chk CHECK (payment_status IN ('unpaid', 'paid'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS expenses_no_unique ON expenses (expense_no);

-- ── Complaints (tickets) ─────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS ticket_no_seq START 1;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ticket_no TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS photos TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS resolution_proof_url TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;
UPDATE complaints SET ticket_no = 'TCK-' || lpad(nextval('ticket_no_seq')::text, 6, '0') WHERE ticket_no IS NULL;
ALTER TABLE complaints ALTER COLUMN ticket_no SET DEFAULT ('TCK-' || lpad(nextval('ticket_no_seq')::text, 6, '0'));
UPDATE complaints SET title = left(description, 60) WHERE title IS NULL;
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'complaints'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP EXECUTE format('ALTER TABLE complaints DROP CONSTRAINT %I', c); END LOOP;
  ALTER TABLE complaints ADD CONSTRAINT complaints_status_chk CHECK (status IN ('open', 'in_progress', 'resolved', 'escalated', 'closed'));
END $$;
DO $$ BEGIN
  ALTER TABLE complaints ADD CONSTRAINT complaints_priority_chk CHECK (priority IN ('low', 'medium', 'high', 'urgent'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS complaint_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  author_id UUID REFERENCES profiles(id),
  author_role TEXT NOT NULL,
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_complaint_responses_complaint ON complaint_responses (complaint_id);

-- ── Announcements ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 2 AND 160),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 2 AND 4000),
  library_ids UUID[],
  audience TEXT NOT NULL DEFAULT 'students' CHECK (audience IN ('students', 'librarians', 'both', 'owners', 'everyone')),
  shift_id UUID REFERENCES shift_templates(id) ON DELETE SET NULL,
  student_profile_ids UUID[],
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_by UUID REFERENCES profiles(id),
  created_by_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_org ON announcements (organization_id, created_at DESC);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS announcement_id UUID REFERENCES announcements(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications (recipient_id, created_at DESC);

-- ── Activity logs ────────────────────────────────────────────────────────
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS library_id UUID REFERENCES libraries(id) ON DELETE SET NULL;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS role TEXT;
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);

-- ── Attendance (GPS check-in, no check-out) ──────────────────────────────
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS latitude NUMERIC(10,7);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS longitude NUMERIC(10,7);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS distance_m INTEGER;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS accuracy_m INTEGER;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS verification TEXT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS failure_reason TEXT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS original_check_in_time TIMESTAMPTZ;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS correction_reason TEXT;
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS corrected_by UUID REFERENCES profiles(id);
DO $$ BEGIN
  ALTER TABLE attendance_records ADD CONSTRAINT attendance_verification_chk CHECK (verification IS NULL OR verification IN ('gps_verified', 'gps_failed', 'manual'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- A failed GPS attempt is stored as a row too; the one-per-day rule only applies to successful check-ins.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'attendance_records'::regclass AND contype = 'u'
  LOOP EXECUTE format('ALTER TABLE attendance_records DROP CONSTRAINT %I', c); END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_one_success_per_day
  ON attendance_records (member_id, shift_template_id, attendance_date)
  WHERE verification IS DISTINCT FROM 'gps_failed';

-- ── To-do & notes ────────────────────────────────────────────────────────
ALTER TABLE study_tasks ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE study_tasks ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE study_tasks ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE study_tasks ADD COLUMN IF NOT EXISTS reminder_at TIMESTAMPTZ;
DO $$ BEGIN
  ALTER TABLE study_tasks ADD CONSTRAINT study_tasks_priority_chk CHECK (priority IN ('low', 'medium', 'high'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS student_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  body TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_student_notes_profile ON student_notes (profile_id);

-- ── Support ──────────────────────────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS support_no_seq START 1;
CREATE TABLE IF NOT EXISTS support_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no TEXT NOT NULL UNIQUE DEFAULT ('SUP-' || lpad(nextval('support_no_seq')::text, 6, '0')),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  library_id UUID REFERENCES libraries(id) ON DELETE SET NULL,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('technical', 'feedback', 'contact_owner', 'contact_librarian')),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 2 AND 160),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 2 AND 4000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  response TEXT,
  responded_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_profile ON support_requests (profile_id);

-- ── Sessions & OTP ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  device TEXT,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_sessions_profile ON user_sessions (profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('phone', 'email')),
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_profile ON otp_codes (profile_id, channel);
