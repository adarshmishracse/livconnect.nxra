-- Every copy gets a scannable barcode (staff issue books by barcode, not internal ids).
UPDATE book_copies SET barcode = 'BK' || upper(substr(md5(id::text), 1, 8)) WHERE barcode IS NULL;
-- Keep books.total/available_copies consistent with actual copies.
UPDATE books b SET
  total_copies = (SELECT COUNT(*) FROM book_copies c WHERE c.book_id = b.id),
  available_copies = (SELECT COUNT(*) FROM book_copies c WHERE c.book_id = b.id AND c.status = 'available');
CREATE INDEX IF NOT EXISTS idx_book_issues_org_status ON book_issues (organization_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_seat_alloc_seat_shift ON seat_allocations (seat_id, shift_template_id) WHERE is_active;
