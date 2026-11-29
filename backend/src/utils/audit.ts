import { Request } from 'express';
import { query } from '../db/pool';
import { logger } from './logger';
import type { AuthUser } from '../middleware/auth.middleware';

type Queryable = { query: (text: string, params?: any[]) => Promise<any> };

export interface ActivityInput {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  libraryId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  /** Needed when the first argument is a DB client rather than the request. */
  user?: AuthUser | null;
  organizationId?: string | null;
}

const isRequest = (x: any): x is Request => !!x && typeof x === 'object' && 'headers' in x && 'method' in x;

/**
 * Writes one activity-log row (audit_logs). Pass the request (uses the pool and req.user) or a
 * transaction client (then pass `user`, or the request as the third argument) so the log commits
 * with the change. Never throws on the request path — a failed log is reported, not fatal.
 */
export async function logActivity(ctx: Request | Queryable, input: ActivityInput, req?: Request): Promise<void> {
  const request = isRequest(ctx) ? ctx : req;
  const db: Queryable = isRequest(ctx) ? { query } : ctx;
  const user = input.user ?? request?.user ?? null;
  const sql = `INSERT INTO audit_logs (organization_id, user_id, role, action, resource_type, resource_id, library_id,
                 old_values, new_values, ip_address, user_agent)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`;
  const params = [
    input.organizationId ?? user?.organization_id ?? null,
    user?.id ?? null,
    user?.role ?? null,
    input.action,
    input.resourceType,
    input.resourceId ?? null,
    input.libraryId ?? null,
    input.oldValues === undefined ? null : JSON.stringify(input.oldValues),
    input.newValues === undefined ? null : JSON.stringify(input.newValues),
    request?.ip ?? null,
    (request?.headers['user-agent'] as string | undefined)?.slice(0, 300) ?? null,
  ];
  try {
    await db.query(sql, params);
  } catch (err) {
    // Inside a transaction a failure here would abort it; surface instead of swallowing there.
    if (!isRequest(ctx)) throw err;
    logger.error('Failed to write activity log', { action: input.action, err: (err as Error).message });
  }
}
