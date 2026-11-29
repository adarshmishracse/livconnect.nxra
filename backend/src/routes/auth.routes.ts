import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { authenticate, signToken } from '../middleware/auth.middleware';
import { sendSuccess } from '../utils/response';
import { ConflictError, UnauthorizedError } from '../utils/errors';
import { normalizeMobile } from '../utils/phone';
import { logActivity } from '../utils/audit';
import { meProfile } from '../utils/profile';

const router = Router();

const mobile = z.string().transform((v, ctx) => {
  const n = normalizeMobile(v);
  if (!n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid 10-digit mobile number' });
  return n ?? '';
});
const optText = (max = 200) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined));

// Self-registration only ever creates a student or a new owner (business) — never staff, admin or founder.
const registerSchema = z.object({
  account_type: z.enum(['owner', 'student', 'library_owner']),
  full_name: z.string().trim().min(2).max(120),
  phone: mobile,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('').transform(() => undefined)),
  password: z.string().min(8, 'Password must be at least 8 characters').max(200),
  business_name: optText(160),
  organization_name: optText(160),
  date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('').transform(() => undefined)),
  education: optText(120),
  education_level: optText(120),
  school_college: optText(160),
  course: optText(120),
  emergency_contact_name: optText(120),
  emergency_contact_phone: optText(20),
  avatar_url: optText(500),
}).transform(b => ({
  ...b,
  account_type: b.account_type === 'student' ? 'student' as const : 'owner' as const,
  business_name: b.business_name ?? b.organization_name,
  education: b.education ?? b.education_level,
})).refine(b => b.account_type !== 'owner' || !!b.business_name, { message: 'Business name is required', path: ['business_name'] });

const loginSchema = z.object({
  identifier: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  password: z.string().min(1),
  device: z.string().trim().max(120).optional(),
}).refine(b => b.identifier || b.email, { message: 'Mobile number or email is required' });

export async function createSession(profileId: string, req: Request, device?: string) {
  const ua = (req.headers['user-agent'] as string | undefined) ?? '';
  const { rows } = await query(
    `INSERT INTO user_sessions (profile_id, device, ip) VALUES ($1, $2, $3) RETURNING id`,
    [profileId, (device || ua).slice(0, 160) || 'Unknown device', req.ip ?? null]
  );
  return rows[0].id as string;
}

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const b = registerSchema.parse(req.body);
    const byPhone = await query('SELECT id FROM profiles WHERE phone = $1', [b.phone]);
    if (byPhone.rows.length) throw new ConflictError('Mobile number already registered');
    if (b.email) {
      const byEmail = await query('SELECT id FROM profiles WHERE lower(email) = $1', [b.email]);
      if (byEmail.rows.length) throw new ConflictError('Email already registered');
    }
    const hash = await bcrypt.hash(b.password, 12);
    const userId = crypto.randomUUID();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (b.account_type === 'owner') {
        const slug = b.business_name!.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now();
        const org = await client.query(
          `INSERT INTO organizations (name, slug, settings) VALUES ($1, $2, $3) RETURNING id`,
          [b.business_name, slug, JSON.stringify(defaultSettings(b.business_name!))]
        );
        await client.query(
          `INSERT INTO profiles (id, full_name, email, phone, role, organization_id, password_hash, avatar_url)
           VALUES ($1,$2,$3,$4,'library_owner',$5,$6,$7)`,
          [userId, b.full_name, b.email ?? null, b.phone, org.rows[0].id, hash, b.avatar_url ?? null]
        );
      } else {
        await client.query(
          `INSERT INTO profiles (id, full_name, email, phone, role, organization_id, password_hash, avatar_url, date_of_birth,
             education, education_level, school_college, course, emergency_contact_name, emergency_contact_phone, student_code)
           VALUES ($1,$2,$3,$4,'member',NULL,$5,$6,$7,$8,$8,$9,$10,$11,$12,'STU-' || lpad(nextval('student_code_seq')::text, 6, '0'))`,
          [userId, b.full_name, b.email ?? null, b.phone, hash, b.avatar_url ?? null, b.date_of_birth ?? null,
            b.education ?? null, b.school_college ?? null, b.course ?? null, b.emergency_contact_name ?? null, b.emergency_contact_phone ?? null]
        );
        // A library may already have added this student by mobile number: claim those rows.
        await client.query('UPDATE members SET profile_id = $1, updated_at = NOW() WHERE phone = $2 AND profile_id IS NULL', [userId, b.phone]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    const sid = await createSession(userId, req, req.body?.device);
    const user = await meProfile(userId);
    await logActivity(req, {
      action: 'account.registered', resourceType: 'profile', resourceId: userId,
      user: { id: userId, email: user.email, role: user.role, organization_id: user.organization_id },
      newValues: { account_type: b.account_type, full_name: b.full_name },
    });
    return sendSuccess(res, { token: signToken(user, sid), user }, 'Registration successful', 201);
  } catch (err) { next(err); }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const b = loginSchema.parse(req.body);
    const id = (b.identifier ?? b.email)!;
    const phone = id.includes('@') ? null : normalizeMobile(id);
    const SELECT = `SELECT p.id, p.password_hash, p.is_active, p.deleted_at, o.status::text AS org_status
                    FROM profiles p LEFT JOIN organizations o ON o.id = p.organization_id`;
    const { rows } = phone
      ? await query(`${SELECT} WHERE p.phone = $1`, [phone])
      : await query(`${SELECT} WHERE lower(p.email) = lower($1)`, [id]);
    const row = rows[0];
    if (!row || !row.password_hash || !(await bcrypt.compare(b.password, row.password_hash))) {
      throw new UnauthorizedError('Invalid credentials');
    }
    if (!row.is_active || row.deleted_at) throw new UnauthorizedError('This account is deactivated. Contact support.');
    if (row.org_status === 'suspended') throw new UnauthorizedError('This business account is suspended. Contact LivConnect support.');
    await query('UPDATE profiles SET last_login_at = NOW() WHERE id = $1', [row.id]);
    const sid = await createSession(row.id, req, b.device);
    const user = await meProfile(row.id);
    await logActivity(req, {
      action: 'auth.login', resourceType: 'session', resourceId: sid,
      user: { id: user.id, email: user.email, role: user.role, organization_id: user.organization_id },
    });
    return sendSuccess(res, { token: signToken(user, sid), user });
  } catch (err) { next(err); }
});

router.post('/logout', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await query('UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL', [req.user!.sid]);
    return sendSuccess(res, {}, 'Logged out');
  } catch (err) { next(err); }
});

// Kept for older clients; same payload as GET /me.
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try { return sendSuccess(res, await meProfile(req.user!.id)); } catch (err) { next(err); }
});

export function defaultSettings(businessName: string) {
  return {
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    app_name: 'LivConnect',
    logo_url: null,
    business_name: businessName,
    business_phone: null,
    business_email: null,
    business_address: null,
    rules: {
      membership: 'Membership starts on the approved start date and is valid for the plan duration.',
      renewal: 'Request renewal before expiry to keep your seat and shift.',
      cancellation: 'Pending booking requests can be cancelled by the student. Approved memberships are cancelled by the librarian.',
      payment_adjustment: 'Payments are recorded offline by the librarian. Refunds are recorded against the original fee.',
    },
    attendance: { gps_verification: true, default_radius_m: 150, checkin_window_minutes: 30, allow_manual: true },
    security: { min_password_length: 8, session_days: 7 },
  };
}

export default router;
