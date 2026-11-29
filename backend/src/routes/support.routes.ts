import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { logActivity } from '../utils/audit';
import { notify } from '../utils/access';

const router = Router();
router.use(authenticate);

const schema = z.object({
  type: z.enum(['technical', 'feedback', 'contact_owner', 'contact_librarian']),
  subject: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(4000),
  library_id: z.string().uuid().optional(),
});

/**
 * Support / help requests from any role. contact_owner (librarian -> owner) and contact_librarian
 * (student -> librarians of their library) also drop an in-app notification on the addressee.
 */
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const b = schema.parse(req.body);
    const u = req.user!;
    let orgId = u.organization_id;
    let libraryId: string | null = null;
    if (u.role === 'member') {
      const { rows } = await query(
        `SELECT m.organization_id, m.library_id FROM members m
         LEFT JOIN memberships ms ON ms.member_id = m.id
         WHERE m.profile_id = $1 AND m.deleted_at IS NULL ${b.library_id ? 'AND m.library_id = $2' : ''}
         ORDER BY ms.end_date DESC NULLS LAST LIMIT 1`, b.library_id ? [u.id, b.library_id] : [u.id]);
      orgId = rows[0]?.organization_id ?? null;
      libraryId = rows[0]?.library_id ?? null;
    } else if (b.library_id) {
      libraryId = b.library_id;
    }
    const { rows } = await query(
      `INSERT INTO support_requests (organization_id, library_id, profile_id, role, type, subject, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [orgId, libraryId, u.id, u.role, b.type, b.subject, b.message]
    );
    const ticket = rows[0];
    const { rows: me } = await query('SELECT full_name FROM profiles WHERE id = $1', [u.id]);
    let recipients: { id: string }[] = [];
    if (b.type === 'contact_owner' && orgId) {
      recipients = (await query(`SELECT id FROM profiles WHERE organization_id = $1 AND role IN ('library_owner','library_admin') AND is_active`, [orgId])).rows;
    } else if (b.type === 'contact_librarian' && libraryId) {
      recipients = (await query(`SELECT DISTINCT profile_id AS id FROM staff_members WHERE library_id = $1 AND is_active AND profile_id IS NOT NULL`, [libraryId])).rows;
    }
    for (const r of recipients) {
      await notify(null, {
        organization_id: orgId!, recipient_id: r.id, member_id: null, type: 'system',
        title: `Message from ${me[0]?.full_name ?? 'a user'}: ${b.subject}`, body: b.message,
        data: { kind: 'support', support_id: ticket.id },
      });
    }
    await logActivity(req, { action: 'support.created', resourceType: 'support_request', resourceId: ticket.id, libraryId, newValues: { type: b.type, subject: b.subject } });
    return sendSuccess(res, ticket, 'Request submitted', 201);
  } catch (err) { next(err); }
});

router.get('/mine', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM support_requests WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user!.id]);
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

export default router;
