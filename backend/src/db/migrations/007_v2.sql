-- V2 scope (PDF "Fresh Development Structure V2"): QR joining, location attendance, expenses,
-- librarian attendance, student warnings, library timings. Old feature tables are kept (no data dropped).

ALTER TABLE libraries ADD COLUMN IF NOT EXISTS opens_at TIME;
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS closes_at TIME;
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS attendance_radius_m INTEGER NOT NULL DEFAULT 150;
ALTER TABLE libraries ADD COLUMN IF NOT EXISTS timing_updated_at TIMESTAMPTZ;
DO $$ BEGIN
  ALTER TABLE libraries ADD CONSTRAINT libraries_attendance_radius_chk CHECK (attendance_radius_m BETWEEN 20 AND 5000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Soft delete: deleting a student keeps attendance/payment history.
ALTER TABLE members ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_members_library_active ON members (library_id) WHERE deleted_at IS NULL;

-- Location-based attendance needs its own check-in method value.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'attendance_records'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%check_in_method%'
  LOOP
    EXECUTE format('ALTER TABLE attendance_records DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE attendance_records ADD CONSTRAINT attendance_records_check_in_method_check
    CHECK (check_in_method IN ('manual', 'qr', 'barcode', 'rfid', 'location'));
END $$;

CREATE TABLE IF NOT EXISTS library_join_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6,16}$'),
  created_by UUID REFERENCES profiles(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deactivated_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS library_join_codes_one_active ON library_join_codes (library_id) WHERE is_active;

CREATE TABLE IF NOT EXISTS join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES library_branches(id),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES shift_templates(id),
  member_id UUID REFERENCES members(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 500),
  decided_by UUID REFERENCES profiles(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS join_requests_one_pending ON join_requests (profile_id, library_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_join_requests_library_status ON join_requests (library_id, status);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (length(category) BETWEEN 2 AND 60),
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  expense_date DATE NOT NULL,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expenses_org_date ON expenses (organization_id, expense_date);

CREATE TABLE IF NOT EXISTS staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, attendance_date)
);
CREATE INDEX IF NOT EXISTS idx_staff_attendance_org_date ON staff_attendance (organization_id, attendance_date);

CREATE TABLE IF NOT EXISTS student_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  library_id UUID NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (length(message) BETWEEN 3 AND 1000),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_student_warnings_member ON student_warnings (member_id);
