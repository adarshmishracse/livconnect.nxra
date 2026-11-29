import { Pool, PoolClient, types } from 'pg';
import { env } from '../config/env';
import { logger } from '../utils/logger';

// Return DATE columns as plain 'YYYY-MM-DD'. pg's default turns them into local-midnight Date objects,
// which serialize as the previous day in UTC for IST (+05:30) servers.
types.setTypeParser(types.builtins.DATE, (v: string) => v);
// NUMERIC/DECIMAL (fees, amounts) as numbers so the app can do arithmetic on them.
types.setTypeParser(types.builtins.NUMERIC, (v: string) => (v === null ? null : parseFloat(v)) as any);

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  // Opening a connection through Docker Desktop's port proxy is slow when the host is busy;
  // keep established connections open in development instead of re-opening them per burst.
  idleTimeoutMillis: env.NODE_ENV === 'production' ? 30000 : 0,
  connectionTimeoutMillis: 20000,
  keepAlive: true,
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle PostgreSQL client', err);
});

export async function withTransaction<T>(
  callback: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function query<T = any>(
  text: string,
  params?: any[]
): Promise<{ rows: T[]; rowCount: number | null }> {
  const start = Date.now();
  const result = await pool.query(text, params);
  const duration = Date.now() - start;
  if (duration > 100) {
    logger.warn('Slow query', { text: text.slice(0, 100), duration });
  }
  return result;
}
