import { Router, Request, Response, NextFunction } from 'express';
import { query } from '../../db/pool';
import { sendSuccess } from '../../utils/response';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { istNow, toMinutes } from '../../utils/time';
import { logActivity } from '../../utils/audit';
import { sendExport } from '../../reports/export';
import { libraryFor, myLibraryIds, myMember } from './core';
import { PRIORITIES, isoDate, notifyOwners, notifyStudent, optText, orgSettings, requireText } from './shared';

const router = Router();
const wrap = (fn: (req: Request, res: Response) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

/** "HH:MM" on an IST date -> ISO timestamp. */
const istTimestamp = (date: string, hhmm: string) => `${date}T${hhmm.slice(0, 5)}:00+05:30`;

// ── L8 Attendance ────────────────────────────────────────────────────────
router.get('/attendance', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const q = req.query as Record<string, string | undefined>;
  const date = q.date ? isoDate(q.date, 'date') : istNow().date;
  const params: any[] = [lib.branch_id, date];
  const filters: string[] = [];
  const add = (sql: string, v: any) => { params.push(v); filters.push(sql.replace(/\?/g, `$${params.length}`)); };
  if (q.student) add(`(x.student_name ILIKE '%' || ? || '%' OR x.student_id ILIKE '%' || ? || '%')`, q.student);
  if (q.member_id) add('x.member_id = ?', q.member_id);
  if (q.shift_id) add('x.shift_id = ?', q.shift_id);
  if (q.status) add('x.status = ?', q.status);
  if (q.verification) add('x.verification = ?', q.verification);
  // Records for the day, plus active members of the day without a successful check-in (shown as absent).
  const { rows } = await query(
    `SELECT * FROM (
       SELECT ar.id, ar.member_id, m.full_name AS student_name, COALESCE(p.student_code, m.membership_number) AS student_id,
              ar.attendance_date AS date, ar.shift_template_id AS shift_id, sh.name AS shift, ar.check_in_time,
              ar.status::text AS status, ar.verification, ar.latitude::float AS latitude, ar.longitude::float AS longitude,
              ar.distance_m, ar.accuracy_m, ar.failure_reason, ar.original_check_in_time, ar.correction_reason
       FROM attendance_records ar JOIN members m ON m.id=ar.member_id LEFT JOIN profiles p ON p.id=m.profile_id
       LEFT JOIN shift_templates sh ON sh.id=ar.shift_template_id
       WHERE ar.branch_id=$1 AND ar.attendance_date=$2
       UNION ALL
       SELECT NULL, m.id, m.full_name, COALESCE(p.student_code, m.membership_number), $2::date, ms.shift_template_id, sh.name, NULL,
              'absent', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL
       FROM memberships ms JOIN members m ON m.id=ms.member_id LEFT JOIN profiles p ON p.id=m.profile_id
       LEFT JOIN shift_templates sh ON sh.id=ms.shift_template_id
       WHERE ms.branch_id=$1 AND ms.status='active' AND $2::date BETWEEN ms.start_date AND ms.end_date AND m.deleted_at IS NULL
         AND $2::date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
         AND NOT EXISTS (SELECT 1 FROM attendance_records a2 WHERE a2.member_id=m.id AND a2.attendance_date=$2
                           AND a2.shift_template_id=ms.shift_template_id AND a2.verification IS DISTINCT FROM 'gps_failed')
     ) x ${filters.length ? 'WHERE ' + filters.join(' AND ') : ''}
     ORDER BY x.check_in_time DESC NULLS LAST, x.student_name`, params);
  if (q.format === 'xlsx' || q.format === 'pdf') {
    return sendExport(res, {
      title: `Attendance ${date} — ${lib.name}`,
      columns: [
        { key: 'student_id', label: 'Student ID' }, { key: 'student_name', label: 'Student' }, { key: 'shift', label: 'Shift' },
        { key: 'check_in_time', label: 'Check-in' }, { key: 'status', label: 'Status' }, { key: 'verification', label: 'Verification' },
        { key: 'distance_m', label: 'Distance (m)' }, { key: 'failure_reason', label: 'Failure reason' },
      ],
      rows, totals: { student_name: `${rows.filter(r => r.status !== 'absent').length} present / ${rows.length} rows` }, format: q.format,
    } as any);
  }
  const summary = rows.reduce((acc: Record<string, number>, r) => { acc[r.verification === 'gps_failed' ? 'gps_failed' : r.status] = (acc[r.verification === 'gps_failed' ? 'gps_failed' : r.status] ?? 0) + 1; return acc; }, {});
  sendSuccess(res, { date, summary, items: rows });
}));

router.get('/students/:id/attendance', wrap(async (req, res) => {
  const m = await myMember(req, req.params.id!);
  const { rows } = await query(
    `SELECT ar.id, ar.attendance_date AS date, sh.name AS shift, ar.check_in_time, ar.status::text AS status, ar.verification, ar.distance_m, ar.failure_reason
     FROM attendance_records ar LEFT JOIN shift_templates sh ON sh.id=ar.shift_template_id WHERE ar.member_id=$1
     ORDER BY ar.attendance_date DESC, ar.check_in_time DESC LIMIT 365`, [m.id]);
  sendSuccess(res, rows);
}));

router.post('/attendance/manual', wrap(async (req, res) => {
  const b = req.body ?? {};
  const m = await myMember(req, b.member_id);
  const settings = await orgSettings(m.organization_id);
  if (!settings.attendance.allow_manual) throw new AppError('Manual attendance is turned off by the owner', 403, 'FORBIDDEN');
  const date = b.date ? isoDate(b.date, 'date') : istNow().date;
  if (date > istNow().date) throw new AppError('Date cannot be in the future', 400, 'VALIDATION_ERROR');
  const time = String(b.time ?? '').slice(0, 5);
  if (toMinutes(time) === null) throw new AppError('Time must be HH:MM', 400, 'VALIDATION_ERROR');
  const reason = requireText(b.reason, 'Reason', 3, 500);
  const { rows: ms } = await query(
    `SELECT * FROM memberships WHERE member_id=$1 AND status='active' AND $2::date BETWEEN start_date AND end_date
       AND ($3::uuid IS NULL OR shift_template_id=$3) ORDER BY end_date DESC LIMIT 1`, [m.id, date, b.shift_id ?? null]);
  if (!ms[0]) throw new ConflictError('This student has no active membership on that date');
  try {
    const { rows } = await query(
      `INSERT INTO attendance_records (member_id, membership_id, shift_template_id, seat_id, organization_id, branch_id, attendance_date,
         check_in_time, status, check_in_method, verification, correction_reason, created_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'present','manual','manual',$9,$10,$9) RETURNING id`,
      [m.id, ms[0].id, ms[0].shift_template_id, ms[0].seat_id, m.organization_id, ms[0].branch_id, date, istTimestamp(date, time), reason, req.user!.id]);
    await logActivity(req, { action: 'attendance.manual', resourceType: 'attendance', resourceId: rows[0].id, libraryId: m.library_id, newValues: { member_id: m.id, date, time, reason } });
    sendSuccess(res, { id: rows[0].id, date, time, verification: 'manual' }, 'Attendance recorded', 201);
  } catch (e: any) {
    if (e?.code === '23505') throw new ConflictError('Attendance for this student and shift is already recorded that day');
    throw e;
  }
}));

router.patch('/attendance/:id', wrap(async (req, res) => {
  const ids = await myLibraryIds(req);
  const { rows: ex } = await query(
    `SELECT ar.*, b.library_id FROM attendance_records ar JOIN library_branches b ON b.id=ar.branch_id WHERE ar.id=$1 AND b.library_id = ANY($2::uuid[])`,
    [req.params.id, ids]);
  const a = ex[0];
  if (!a) throw new NotFoundError('Attendance record');
  const settings = await orgSettings(a.organization_id);
  if (!settings.attendance.allow_manual) throw new AppError('Attendance corrections are turned off by the owner', 403, 'FORBIDDEN');
  const reason = requireText(req.body?.correction_reason ?? req.body?.reason, 'Correction reason', 3, 500);
  const raw = String(req.body?.check_in_time ?? '');
  const ts = /^\d{1,2}:\d{2}$/.test(raw) ? istTimestamp(String(a.attendance_date).slice(0, 10), raw.padStart(5, '0')) : raw;
  if (!ts || Number.isNaN(Date.parse(ts))) throw new AppError('check_in_time must be HH:MM or an ISO time', 400, 'VALIDATION_ERROR');
  const status = req.body?.status && ['present', 'absent', 'late'].includes(req.body.status) ? req.body.status : (a.verification === 'gps_failed' ? 'present' : a.status);
  try {
    await query(
      `UPDATE attendance_records SET original_check_in_time=COALESCE(original_check_in_time, check_in_time), check_in_time=$2,
         correction_reason=$3, corrected_by=$4, updated_by=$4, status=$5::attendance_status,
         verification=CASE WHEN verification='gps_failed' THEN 'manual' ELSE verification END, updated_at=NOW() WHERE id=$1`,
      [a.id, ts, reason, req.user!.id, status]);
  } catch (e: any) {
    if (e?.code === '23505') throw new ConflictError('There is already a check-in for this student and shift that day');
    throw e;
  }
  await logActivity(req, { action: 'attendance.correct', resourceType: 'attendance', resourceId: a.id, libraryId: a.library_id,
    oldValues: { check_in_time: a.check_in_time, status: a.status, verification: a.verification }, newValues: { check_in_time: ts, status, reason } });
  sendSuccess(res, { id: a.id, check_in_time: ts, status }, 'Attendance corrected');
}));

// ── L13 Complaints ───────────────────────────────────────────────────────
const COMPLAINT_COLS = `
  c.id, c.ticket_no AS ticket_id, c.ticket_no, m.full_name AS student_name, COALESCE(p.student_code, m.membership_number) AS student_id,
  m.phone AS student_mobile, c.category, c.title, c.description, c.photos, c.photo_url, c.priority, c.status, c.resolution_proof_url,
  c.response, c.created_at AS date, c.updated_at, c.escalated_at, c.member_id`;
const COMPLAINT_FROM = `FROM complaints c JOIN members m ON m.id=c.member_id LEFT JOIN profiles p ON p.id=c.profile_id`;

router.get('/complaints', wrap(async (req, res) => {
  const lib = await libraryFor(req);
  const params: any[] = [lib.id];
  let filter = '';
  for (const k of ['status', 'priority', 'category'] as const) {
    if (req.query[k]) { params.push(String(req.query[k])); filter += ` AND c.${k}=$${params.length}`; }
  }
  const { rows } = await query(
    `SELECT ${COMPLAINT_COLS} ${COMPLAINT_FROM} WHERE c.library_id=$1 ${filter}
     ORDER BY CASE c.status WHEN 'escalated' THEN 0 WHEN 'open' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END,
              CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, c.created_at DESC LIMIT 300`, params);
  const { rows: counts } = await query(`SELECT status, COUNT(*)::int AS n FROM complaints WHERE library_id=$1 GROUP BY status`, [lib.id]);
  sendSuccess(res, { items: rows, counts: Object.fromEntries(counts.map(c => [c.status, c.n])) });
}));

async function myComplaint(req: Request, id: string) {
  const ids = await myLibraryIds(req);
  const { rows } = await query(`SELECT * FROM complaints WHERE id=$1 AND library_id = ANY($2::uuid[])`, [id, ids]);
  if (!rows[0]) throw new NotFoundError('Complaint');
  return rows[0];
}

export async function complaintResponses(complaintId: string) {
  const { rows } = await query(
    `SELECT r.id, r.message, r.author_role, r.created_at, p.full_name AS author_name
     FROM complaint_responses r LEFT JOIN profiles p ON p.id=r.author_id WHERE r.complaint_id=$1 ORDER BY r.created_at`, [complaintId]);
  return rows;
}

router.get('/complaints/:id', wrap(async (req, res) => {
  const c = await myComplaint(req, req.params.id!);
  const { rows } = await query(`SELECT ${COMPLAINT_COLS} ${COMPLAINT_FROM} WHERE c.id=$1`, [c.id]);
  sendSuccess(res, { ...rows[0], responses: await complaintResponses(c.id) });
}));

router.patch('/complaints/:id', wrap(async (req, res) => {
  const c = await myComplaint(req, req.params.id!);
  const sets: Record<string, any> = {};
  if (req.body?.priority !== undefined) {
    if (!PRIORITIES.includes(req.body.priority)) throw new AppError(`Priority must be one of: ${PRIORITIES.join(', ')}`, 400, 'VALIDATION_ERROR');
    sets.priority = req.body.priority;
  }
  if (req.body?.status !== undefined) {
    if (!['in_progress', 'resolved', 'open'].includes(req.body.status)) throw new AppError('Status must be in_progress, resolved or open', 400, 'VALIDATION_ERROR');
    if (c.status === 'resolved' && req.body.status !== 'open') throw new ConflictError('This complaint is already resolved');
    sets.status = req.body.status;
  }
  if (req.body?.resolution_proof_url !== undefined) sets.resolution_proof_url = optText(req.body.resolution_proof_url, 500);
  if (!Object.keys(sets).length) throw new AppError('Nothing to update', 400, 'VALIDATION_ERROR');
  const keys = Object.keys(sets);
  await query(`UPDATE complaints SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(', ')}, updated_at=NOW() WHERE id=$1`, [c.id, ...keys.map(k => sets[k])]);
  if (sets.status && sets.status !== c.status) {
    await notifyStudent(null, { orgId: c.organization_id, profileId: c.profile_id, memberId: c.member_id, kind: 'complaint_update', type: 'complaint',
      title: sets.status === 'resolved' ? `Complaint ${c.ticket_no} resolved` : sets.status === 'in_progress' ? `Work started on ${c.ticket_no}` : `Complaint ${c.ticket_no} reopened`,
      body: c.title ?? c.category, data: { complaint_id: c.id } });
  }
  await logActivity(req, { action: 'complaint.update', resourceType: 'complaint', resourceId: c.id, libraryId: c.library_id,
    oldValues: Object.fromEntries(keys.map(k => [k, c[k]])), newValues: sets });
  const { rows } = await query(`SELECT ${COMPLAINT_COLS} ${COMPLAINT_FROM} WHERE c.id=$1`, [c.id]);
  sendSuccess(res, { ...rows[0], responses: await complaintResponses(c.id) });
}));

router.post('/complaints/:id/responses', wrap(async (req, res) => {
  const c = await myComplaint(req, req.params.id!);
  const message = requireText(req.body?.message, 'Message', 1, 2000);
  const proof = optText(req.body?.resolution_proof_url, 500);
  const { rows } = await query(
    `INSERT INTO complaint_responses (complaint_id, author_id, author_role, message) VALUES ($1,$2,'librarian',$3) RETURNING id, created_at`,
    [c.id, req.user!.id, message]);
  await query(`UPDATE complaints SET response=$2, responded_by=$3, resolution_proof_url=COALESCE($4, resolution_proof_url),
                 status=CASE WHEN status='open' THEN 'in_progress' ELSE status END, updated_at=NOW() WHERE id=$1`, [c.id, message, req.user!.id, proof]);
  await notifyStudent(null, { orgId: c.organization_id, profileId: c.profile_id, memberId: c.member_id, kind: 'complaint_response', type: 'complaint',
    title: `Reply on ${c.ticket_no}`, body: message.slice(0, 200), data: { complaint_id: c.id } });
  await logActivity(req, { action: 'complaint.respond', resourceType: 'complaint', resourceId: c.id, libraryId: c.library_id, newValues: { message, resolution_proof_url: proof } });
  sendSuccess(res, { id: rows[0].id, created_at: rows[0].created_at, responses: await complaintResponses(c.id) }, 'Response added', 201);
}));

router.post('/complaints/:id/escalate', wrap(async (req, res) => {
  const c = await myComplaint(req, req.params.id!);
  if (c.status === 'resolved') throw new ConflictError('Resolved complaints cannot be escalated');
  if (c.status === 'escalated') throw new ConflictError('Already escalated to the owner');
  const note = optText(req.body?.note ?? req.body?.message, 1000);
  await query(`UPDATE complaints SET status='escalated', escalated_at=NOW(), updated_at=NOW() WHERE id=$1`, [c.id]);
  if (note) await query(`INSERT INTO complaint_responses (complaint_id, author_id, author_role, message) VALUES ($1,$2,'librarian',$3)`, [c.id, req.user!.id, `Escalated to owner: ${note}`]);
  await notifyOwners(null, c.organization_id, `Complaint ${c.ticket_no} escalated`, c.title ?? c.category, { kind: 'complaint_escalated', complaint_id: c.id });
  await logActivity(req, { action: 'complaint.escalate', resourceType: 'complaint', resourceId: c.id, libraryId: c.library_id, oldValues: { status: c.status }, newValues: { status: 'escalated', note } });
  sendSuccess(res, { id: c.id, status: 'escalated' }, 'Escalated to owner');
}));

export default router;
