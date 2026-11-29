import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import { query } from '../db/pool';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  organization_id: string | null;
  /** Login session id (user_sessions.id) carried in the JWT as `sid`. */
  sid?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: { id: string; email: string | null; role: string; organization_id: string | null }, sid: string) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, organization_id: user.organization_id, sid },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions
  );
}

// last_seen_at is written at most once a minute per session to keep every request cheap.
const lastTouched = new Map<string, number>();

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }
    const token = authHeader.slice(7);
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser & { iat: number; exp: number };
    if (!payload.sid) throw new UnauthorizedError('Session expired — please log in again');

    const { rows } = await query(
      `SELECT p.id, p.email, p.role, p.organization_id, p.is_active, p.deleted_at, s.id AS session_id, s.revoked_at,
              o.status::text AS org_status
       FROM profiles p LEFT JOIN user_sessions s ON s.id = $2 AND s.profile_id = p.id
       LEFT JOIN organizations o ON o.id = p.organization_id
       WHERE p.id = $1`,
      [payload.id, payload.sid]
    );
    const row = rows[0];
    if (!row || !row.is_active || row.deleted_at) throw new UnauthorizedError('User not found or inactive');
    if (!row.session_id || row.revoked_at !== null) throw new UnauthorizedError('This session was logged out');
    if (row.org_status === 'suspended') throw new UnauthorizedError('This business account is suspended. Contact LivConnect support.');

    const now = Date.now();
    if ((lastTouched.get(payload.sid) ?? 0) < now - 60_000) {
      lastTouched.set(payload.sid, now);
      query('UPDATE user_sessions SET last_seen_at = NOW() WHERE id = $1', [payload.sid]).catch(() => {});
    }

    req.user = {
      id: row.id,
      email: row.email,
      role: row.role,
      organization_id: row.organization_id,
      sid: payload.sid,
    };
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new UnauthorizedError('Invalid token'));
    } else {
      next(error);
    }
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) return next(new ForbiddenError('Insufficient permissions'));
    next();
  };
}

export function requireOrg(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.organization_id) return next(new ForbiddenError('Organization context required'));
  next();
}
