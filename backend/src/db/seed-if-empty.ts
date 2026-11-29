// Seeds demo data only on a brand-new database, so restarts on hosting never reset testers' changes.
import { pool } from './pool';
import { logger } from '../utils/logger';

async function run() {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM profiles WHERE role = 'super_admin'");
  if (rows[0].n > 0) {
    logger.info('Database already has data — skipping demo seed');
    await pool.end();
    return;
  }
  logger.info('Empty database — loading demo data');
  await import('./seed-v3'); // runs the seed on import and closes the shared pool when done
}

run().catch((err) => { logger.error('seed-if-empty failed', { error: err.message }); process.exit(1); });
