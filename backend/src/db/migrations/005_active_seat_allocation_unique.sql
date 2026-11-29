-- A released (inactive) allocation must not block re-booking the same seat/shift/dates.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'seat_allocations'::regclass AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE seat_allocations DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS seat_allocations_active_unique
  ON seat_allocations (seat_id, shift_template_id, start_date, end_date) WHERE is_active;
