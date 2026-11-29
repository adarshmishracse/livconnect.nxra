import { Router, Request, Response, NextFunction } from 'express';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth.middleware';
import { sendSuccess, sendPaginated } from '../utils/response';
import { NotFoundError } from '../utils/errors';
import { paging } from '../utils/sql';
import { deliverDueAnnouncements } from '../utils/announcements';

// Every role reads its own in-app notifications here.
const router = Router();
router.use(authenticate);

// Announcements that expired are hidden; everything else addressed to the caller is shown.
const VISIBLE = `n.recipient_id = $1 AND (n.announcement_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM announcements a WHERE a.id = n.announcement_id AND a.expires_at IS NOT NULL AND a.expires_at <= NOW()))`;

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deliverDueAnnouncements();
    const { p, l, offset } = paging(req.query, 30);
    const unreadOnly = req.query.unread === 'true';
    const where = `${VISIBLE}${unreadOnly ? ' AND NOT n.is_read' : ''}`;
    const [{ rows }, { rows: cnt }] = await Promise.all([
      query(
        `SELECT n.id, n.type::text AS type, n.title, n.body AS message, n.body, n.data, n.is_read, n.read_at, n.created_at,
                COALESCE(n.data->>'kind', n.type::text) AS category
         FROM notifications n WHERE ${where} ORDER BY n.created_at DESC LIMIT $2 OFFSET $3`,
        [req.user!.id, l, offset]
      ),
      query(`SELECT COUNT(*)::int AS n FROM notifications n WHERE ${where}`, [req.user!.id]),
    ]);
    return sendPaginated(res, rows, cnt[0].n, p, l);
  } catch (err) { next(err); }
});

router.get('/unread-count', async (req: Request, res: Response, next: NextFunction) => {
  try {
    await deliverDueAnnouncements();
    const { rows } = await query(`SELECT COUNT(*)::int AS count FROM notifications n WHERE ${VISIBLE} AND NOT n.is_read`, [req.user!.id]);
    return sendSuccess(res, { count: rows[0].count });
  } catch (err) { next(err); }
});

router.patch('/read-all', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rowCount } = await query('UPDATE notifications SET is_read = true, read_at = NOW() WHERE recipient_id = $1 AND NOT is_read', [req.user!.id]);
    return sendSuccess(res, { updated: rowCount ?? 0 });
  } catch (err) { next(err); }
});

router.patch('/:id/read', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rows } = await query(
      `UPDATE notifications SET is_read = true, read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND recipient_id = $2 RETURNING id, is_read, read_at`,
      [req.params.id, req.user!.id]
    );
    if (!rows[0]) throw new NotFoundError('Notification');
    return sendSuccess(res, rows[0]);
  } catch (err) { next(err); }
});

export default router;
