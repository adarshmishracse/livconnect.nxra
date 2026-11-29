import { Router, Request, Response, NextFunction } from 'express';
import PDFDocument from 'pdfkit';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { NotFoundError } from '../utils/errors';
import { manageableLibraryIds, OWNER_ROLES } from '../utils/access';
import { money } from './librarian/shared';

const router = Router();
router.use(authenticate);

const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

/**
 * Receipt data. Visible to the student it belongs to, the owner of its organization, and librarians of its library
 * (founders see everything). Anyone else gets 404 so receipt ids can't be probed.
 */
async function loadReceipt(req: Request, id: string) {
  const { rows } = await query(
    `SELECT pt.id, pt.receipt_number, pt.amount::float AS amount, pt.discount_amount::float AS discount, pt.payment_method::text AS payment_method,
            pt.transaction_type, pt.payment_date, pt.reference_number, pt.remarks, pt.status::text AS status, pt.fee_record_id,
            pt.organization_id, m.id AS member_id, m.profile_id, m.full_name AS student_name, COALESCE(p.student_code, m.membership_number) AS student_id,
            l.id AS library_id, l.name AS library_name, concat_ws(', ', l.address, l.city, l.state, l.postal_code) AS library_address, l.contact_phone AS library_phone,
            ms.membership_no, mp.name AS plan, ms.start_date, ms.end_date, s.seat_number, sh.name AS shift,
            pr.full_name AS librarian_name, fr.amount_due::float AS fee_total, fr.description AS fee_description
     FROM payment_transactions pt JOIN members m ON m.id=pt.member_id JOIN libraries l ON l.id=m.library_id
     LEFT JOIN profiles p ON p.id=m.profile_id LEFT JOIN memberships ms ON ms.id=pt.membership_id
     LEFT JOIN membership_plans mp ON mp.id=ms.plan_id LEFT JOIN seats s ON s.id=ms.seat_id LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id
     LEFT JOIN profiles pr ON pr.id=pt.collected_by LEFT JOIN fee_records fr ON fr.id=pt.fee_record_id
     WHERE pt.id=$1`, [id]);
  const r = rows[0];
  if (!r) throw new NotFoundError('Receipt');
  const u = req.user!;
  let allowed = u.role === 'super_admin' || r.profile_id === u.id;
  if (!allowed && OWNER_ROLES.includes(u.role)) allowed = r.organization_id === u.organization_id;
  if (!allowed && u.organization_id === r.organization_id) allowed = (await manageableLibraryIds(u)).includes(r.library_id);
  if (!allowed) throw new NotFoundError('Receipt');

  // Remaining balance right after this payment (payments up to and including it).
  let remaining: number | null = null;
  if (r.fee_record_id) {
    const { rows: paid } = await query(
      `SELECT COALESCE(SUM(CASE WHEN pt.transaction_type='refund' THEN -pt.amount ELSE pt.amount - COALESCE(pt.discount_amount,0) END),0)::float AS paid
       FROM payment_transactions pt WHERE pt.fee_record_id=$1 AND pt.status='completed' AND (pt.payment_date, pt.created_at) <=
         (SELECT payment_date, created_at FROM payment_transactions WHERE id=$2)`, [r.fee_record_id, r.id]);
    remaining = money(Math.max(0, r.fee_total - paid[0].paid));
  }
  return {
    id: r.id, receipt_number: r.receipt_number, type: r.transaction_type === 'refund' ? 'refund' : 'payment', status: r.status,
    library: { name: r.library_name, address: r.library_address, phone: r.library_phone },
    student: { name: r.student_name, student_id: r.student_id },
    membership: r.membership_no ? { membership_no: r.membership_no, plan: r.plan, seat: r.seat_number, shift: r.shift, start_date: r.start_date, end_date: r.end_date } : null,
    fee: r.fee_total !== null ? { description: r.fee_description, total: money(r.fee_total) } : null,
    amount_received: money(r.amount - (r.discount ?? 0)), payment_method: r.payment_method, payment_date: r.payment_date,
    reference: r.reference_number, remarks: r.remarks, librarian_name: r.librarian_name, remaining_balance: remaining,
  };
}

router.get('/:id/receipt', wrap(async (req, res) => {
  sendSuccess(res, await loadReceipt(req, req.params.id!));
}));

const fmtMoney = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `Rs. ${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtDateTime = (d: any) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
const fmtDate = (d: any) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '—');

router.get('/:id/receipt.pdf', wrap(async (req, res) => {
  const r = await loadReceipt(req, req.params.id!);
  const doc = new PDFDocument({ size: 'A5', margin: 36 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${r.receipt_number}.pdf"`);
  doc.pipe(res);

  const blue = '#1D4ED8', muted = '#64748B', text = '#0F172A';
  const width = doc.page.width - 72;
  doc.fillColor(blue).font('Helvetica-Bold').fontSize(20).text('LivConnect', { continued: false });
  doc.fillColor(muted).font('Helvetica').fontSize(9).text(r.type === 'refund' ? 'Refund receipt' : 'Payment receipt');
  doc.moveDown(0.6);
  doc.fillColor(text).font('Helvetica-Bold').fontSize(11).text(r.library.name);
  if (r.library.address) doc.font('Helvetica').fontSize(9).fillColor(muted).text(r.library.address);
  if (r.library.phone) doc.text(`Phone: ${r.library.phone}`);
  doc.moveDown(0.8);
  doc.moveTo(36, doc.y).lineTo(36 + width, doc.y).strokeColor('#E2E8F0').stroke();
  doc.moveDown(0.6);

  const row = (label: string, value: string) => {
    const y = doc.y;
    doc.font('Helvetica').fontSize(9).fillColor(muted).text(label, 36, y, { width: width * 0.42 });
    doc.font('Helvetica-Bold').fontSize(9).fillColor(text).text(value, 36 + width * 0.42, y, { width: width * 0.58, align: 'right' });
    doc.moveDown(0.35);
  };
  row('Receipt number', r.receipt_number);
  row('Date & time', fmtDateTime(r.payment_date));
  row('Student', `${r.student.name} (${r.student.student_id})`);
  if (r.membership) {
    row('Membership', r.membership.membership_no);
    row('Plan', r.membership.plan ?? '—');
    row('Seat / Shift', `${r.membership.seat ?? '—'} · ${r.membership.shift ?? '—'}`);
    row('Period', `${fmtDate(r.membership.start_date)} – ${fmtDate(r.membership.end_date)}`);
  }
  row('Payment method', r.payment_method.replace('_', ' ').toUpperCase());
  if (r.reference) row('Reference', r.reference);
  row('Recorded by', r.librarian_name ?? '—');
  doc.moveDown(0.4);
  doc.moveTo(36, doc.y).lineTo(36 + width, doc.y).strokeColor('#E2E8F0').stroke();
  doc.moveDown(0.6);
  const y = doc.y;
  doc.font('Helvetica-Bold').fontSize(12).fillColor(text).text(r.type === 'refund' ? 'Amount refunded' : 'Amount received', 36, y);
  doc.font('Helvetica-Bold').fontSize(14).fillColor(blue).text(fmtMoney(r.amount_received), 36, y, { width, align: 'right' });
  doc.moveDown(0.6);
  if (r.fee) row('Total fee', fmtMoney(r.fee.total));
  row('Remaining balance', fmtMoney(r.remaining_balance));
  if (r.remarks) { doc.moveDown(0.3); doc.font('Helvetica').fontSize(8).fillColor(muted).text(`Remarks: ${r.remarks}`, 36, doc.y, { width }); }

  doc.font('Helvetica').fontSize(8).fillColor(muted).text('Powered by NXRA', 36, doc.page.height - 50, { width, align: 'center' });
  doc.end();
}));

export default router;
