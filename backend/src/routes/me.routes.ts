import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { query } from '../db/pool';
import { authenticate } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { AppError, ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors';
import { logActivity } from '../utils/audit';
import { meProfile } from '../utils/profile';
import { logger } from '../utils/logger';

const router = Router();
router.use(authenticate);

const optText = (max = 200) => z.string().trim().max(max).nullable().optional();
const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().nullable().optional().or(z.literal('').transform(() => null)),
  avatar_url: optText(500),
  education: optText(120),
  school_college: optText(160),
  course: optText(120),
  emergency_contact_name: optText(120),
  emergency_contact_phone: optText(20),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('').transform(() => null)),
}).strict();

router.get('/', async (req, res, next) => {
  try { return sendSuccess(res, await meProfile(req.user!.id)); } catch (err) { next(err); }
});

router.patch('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const b = profileSchema.parse(req.body ?? {});
    const entries = Object.entries(b).filter(([, v]) => v !== undefined);
    if (!entries.length) return sendSuccess(res, await meProfile(req.user!.id));
    if (b.email) {
      const taken = await query('SELECT id FROM profiles WHERE lower(email) = $1 AND id <> $2', [b.email, req.user!.id]);
      if (taken.rows.length) throw new ConflictError('Email already registered');
    }
    const before = await meProfile(req.user!.id);
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`);
    if (b.email !== undefined && b.email !== before.email) sets.push('email_verified = false');
    await query(`UPDATE profiles SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1`, [req.user!.id, ...entries.map(([, v]) => v)]);
    const after = await meProfile(req.user!.id);
    await logActivity(req, {
      action: 'profile.updated', resourceType: 'profile', resourceId: req.user!.id,
      oldValues: Object.fromEntries(entries.map(([k]) => [k, (before as any)[k]])), newValues: Object.fromEntries(entries),
    });
    return sendSuccess(res, after);
  } catch (err) { next(err); }
});

router.post('/password', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { current_password, new_password } = z.object({ current_password: z.string().min(1), new_password: z.string().min(1).max(200) }).parse(req.body);
    const { rows } = await query(
      `SELECT p.password_hash, COALESCE((o.settings->'security'->>'min_password_length')::int, 8) AS min_len
       FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id WHERE p.id = $1`, [req.user!.id]);
    if (!(await bcrypt.compare(current_password, rows[0].password_hash))) throw new UnauthorizedError('Current password is incorrect');
    if (new_password.length < rows[0].min_len) throw new AppError(`New password must be at least ${rows[0].min_len} characters`, 400, 'VALIDATION_ERROR');
    await query('UPDATE profiles SET password_hash = $1, updated_at = NOW() WHERE id = $2', [await bcrypt.hash(new_password, 12), req.user!.id]);
    // Changing the password signs out every other device.
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND id <> $2 AND revoked_at IS NULL', [req.user!.id, req.user!.sid]);
    await logActivity(req, { action: 'profile.password_changed', resourceType: 'profile', resourceId: req.user!.id });
    return sendSuccess(res, {}, 'Password updated');
  } catch (err) { next(err); }
});

router.get('/sessions', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, device, ip, created_at, last_seen_at, revoked_at, (id = $2) AS current
       FROM user_sessions WHERE profile_id = $1 AND revoked_at IS NULL ORDER BY last_seen_at DESC LIMIT 50`,
      [req.user!.id, req.user!.sid]
    );
    return sendSuccess(res, rows);
  } catch (err) { next(err); }
});

router.delete('/sessions/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      'UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND profile_id = $2 AND revoked_at IS NULL RETURNING id',
      [req.params.id, req.user!.id]
    );
    if (!rows[0]) throw new NotFoundError('Session');
    await logActivity(req, { action: 'session.revoked', resourceType: 'session', resourceId: req.params.id });
    return sendSuccess(res, { revoked: true, current: req.params.id === req.user!.sid });
  } catch (err) { next(err); }
});

router.patch('/notification-prefs', async (req, res, next) => {
  try {
    const prefs = z.record(z.union([z.boolean(), z.string(), z.number()])).parse(req.body ?? {});
    const { rows } = await query(
      `UPDATE profiles SET notification_prefs = COALESCE(notification_prefs, '{}'::jsonb) || $2::jsonb, updated_at = NOW()
       WHERE id = $1 RETURNING notification_prefs`, [req.user!.id, JSON.stringify(prefs)]);
    return sendSuccess(res, rows[0].notification_prefs);
  } catch (err) { next(err); }
});

const hashCode = (code: string) => crypto.createHash('sha256').update(code).digest('hex');

// Verification codes are never sent anywhere from this local build: the code is returned as dev_code
// (and logged) so the flow can be completed. Plug an SMS/email provider in here for production.
router.post('/verify/request', async (req, res, next) => {
  try {
    const { channel } = z.object({ channel: z.enum(['phone', 'email']) }).parse(req.body);
    const me = await meProfile(req.user!.id);
    if (channel === 'email' && !me.email) throw new AppError('Add an email address first', 400, 'VALIDATION_ERROR');
    const code = String(crypto.randomInt(100000, 1000000));
    await query('UPDATE otp_codes SET used_at = NOW() WHERE profile_id = $1 AND channel = $2 AND used_at IS NULL', [req.user!.id, channel]);
    await query(
      `INSERT INTO otp_codes (profile_id, channel, code_hash, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes')`,
      [req.user!.id, channel, hashCode(code)]
    );
    logger.info(`[dev] Verification code for ${channel} of ${req.user!.id}: ${code}`);
    return sendSuccess(res, { sent: true, channel, dev_code: code, expires_in_minutes: 10 }, 'Development mode: code shown here instead of being sent');
  } catch (err) { next(err); }
});

router.post('/verify/confirm', async (req, res, next) => {
  try {
    const { channel, code } = z.object({ channel: z.enum(['phone', 'email']), code: z.string().trim().regex(/^\d{6}$/) }).parse(req.body);
    const { rows } = await query(
      `SELECT id FROM otp_codes WHERE profile_id = $1 AND channel = $2 AND code_hash = $3 AND used_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`, [req.user!.id, channel, hashCode(code)]);
    if (!rows[0]) throw new AppError('Invalid or expired code', 400, 'VALIDATION_ERROR');
    await query('UPDATE otp_codes SET used_at = NOW() WHERE id = $1', [rows[0].id]);
    await query(`UPDATE profiles SET ${channel === 'phone' ? 'phone_verified' : 'email_verified'} = true WHERE id = $1`, [req.user!.id]);
    await logActivity(req, { action: `profile.${channel}_verified`, resourceType: 'profile', resourceId: req.user!.id });
    return sendSuccess(res, await meProfile(req.user!.id), 'Verified');
  } catch (err) { next(err); }
});

export default router;
