-- Database Functions (standalone PostgreSQL)

CREATE OR REPLACE FUNCTION check_seat_availability(
  p_seat_id UUID,
  p_shift_template_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_exclude_membership_id UUID DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
  v_conflicts INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_conflicts
  FROM seat_allocations sa
  JOIN memberships m ON sa.membership_id = m.id
  WHERE sa.seat_id = p_seat_id
    AND sa.shift_template_id = p_shift_template_id
    AND sa.is_active = true
    AND m.status IN ('active', 'pending')
    AND (sa.start_date, sa.end_date + INTERVAL '1 day') OVERLAPS (p_start_date, p_end_date + INTERVAL '1 day')
    AND (p_exclude_membership_id IS NULL OR sa.membership_id != p_exclude_membership_id);

  RETURN v_conflicts = 0;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION get_shift_occupancy(
  p_shift_template_id UUID,
  p_date DATE DEFAULT CURRENT_DATE
) RETURNS TABLE(
  shift_id UUID,
  shift_name TEXT,
  total_capacity INTEGER,
  allocated INTEGER,
  checked_in INTEGER,
  available INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    st.id,
    st.name,
    st.capacity,
    COUNT(DISTINCT CASE WHEN m.status = 'active' AND m.start_date <= p_date AND m.end_date >= p_date THEN m.id END)::INTEGER,
    COUNT(DISTINCT CASE WHEN ar.attendance_date = p_date THEN ar.id END)::INTEGER,
    (st.capacity - COUNT(DISTINCT CASE WHEN m.status = 'active' AND m.start_date <= p_date AND m.end_date >= p_date THEN m.id END)::INTEGER)::INTEGER
  FROM shift_templates st
  LEFT JOIN memberships m ON m.shift_template_id = st.id
  LEFT JOIN attendance_records ar ON ar.shift_template_id = st.id AND ar.attendance_date = p_date
  WHERE st.id = p_shift_template_id
  GROUP BY st.id, st.name, st.capacity;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION generate_membership_number(p_org_id UUID) RETURNS TEXT AS $$
DECLARE
  v_count INTEGER;
  v_number TEXT;
  v_exists BOOLEAN;
BEGIN
  LOOP
    SELECT COUNT(*) + 1 INTO v_count FROM members WHERE organization_id = p_org_id;
    v_number := 'MEM' || TO_CHAR(NOW(), 'YYYYMM') || LPAD(v_count::TEXT, 4, '0');
    SELECT EXISTS(SELECT 1 FROM members WHERE membership_number = v_number) INTO v_exists;
    EXIT WHEN NOT v_exists;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_number;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION expire_memberships() RETURNS INTEGER AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE memberships
  SET status = 'expired', actual_end_date = CURRENT_DATE
  WHERE status = 'active' AND end_date < CURRENT_DATE;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION calculate_book_fine(
  p_due_date DATE,
  p_return_date DATE DEFAULT CURRENT_DATE,
  p_fine_per_day DECIMAL DEFAULT 2.00
) RETURNS DECIMAL AS $$
DECLARE
  v_days INTEGER;
BEGIN
  v_days := GREATEST(0, (p_return_date - p_due_date)::INTEGER);
  RETURN v_days * p_fine_per_day;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION allocate_seat_safe(
  p_membership_id UUID,
  p_seat_id UUID,
  p_shift_template_id UUID,
  p_member_id UUID,
  p_organization_id UUID,
  p_branch_id UUID,
  p_start_date DATE,
  p_end_date DATE,
  p_allocated_by UUID DEFAULT NULL
) RETURNS seat_allocations AS $$
DECLARE
  v_available BOOLEAN;
  v_result seat_allocations;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_seat_id::text || p_shift_template_id::text));

  SELECT check_seat_availability(p_seat_id, p_shift_template_id, p_start_date, p_end_date, p_membership_id)
  INTO v_available;

  IF NOT v_available THEN
    RAISE EXCEPTION 'Seat % is already allocated for this shift during the requested period', p_seat_id
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO seat_allocations (
    membership_id, seat_id, shift_template_id, member_id,
    organization_id, branch_id, start_date, end_date, allocated_by
  ) VALUES (
    p_membership_id, p_seat_id, p_shift_template_id, p_member_id,
    p_organization_id, p_branch_id, p_start_date, p_end_date, p_allocated_by
  )
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION get_expiring_memberships(
  p_org_id UUID,
  p_days INTEGER DEFAULT 7
) RETURNS TABLE(
  member_id UUID,
  member_name TEXT,
  member_phone TEXT,
  shift_name TEXT,
  end_date DATE,
  days_remaining INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id,
    m.full_name,
    m.phone,
    st.name,
    ms.end_date,
    (ms.end_date - CURRENT_DATE)::INTEGER
  FROM memberships ms
  JOIN members m ON ms.member_id = m.id
  JOIN shift_templates st ON ms.shift_template_id = st.id
  WHERE ms.organization_id = p_org_id
    AND ms.status = 'active'
    AND ms.end_date BETWEEN CURRENT_DATE AND CURRENT_DATE + p_days
  ORDER BY ms.end_date;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION auto_membership_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.membership_number IS NULL OR NEW.membership_number = '' THEN
    NEW.membership_number := generate_membership_number(NEW.organization_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_auto_membership_number ON members;
CREATE TRIGGER trigger_auto_membership_number
  BEFORE INSERT ON members
  FOR EACH ROW EXECUTE FUNCTION auto_membership_number();
