import { createApp } from './app';
import { env } from './config/env';
import { pool } from './db/pool';
import { logger } from './utils/logger';

async function main() {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query('SELECT 1');
      logger.info('✓ Database connected');
      break;
    } catch (err) {
      if (attempt >= 10) {
        logger.error('✗ Database connection failed — is Docker running? (docker compose up -d postgres)', err);
        process.exit(1);
      }
      logger.warn(`Database not ready, retrying (${attempt}/10)...`);
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`✓ Library API running on http://localhost:${env.PORT}`);
    logger.info(`  Health: http://localhost:${env.PORT}/health`);
    logger.info(`  Environment: ${env.NODE_ENV}`);
  });

  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully');
    server.close(() => pool.end());
  });
  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully');
    server.close(() => pool.end());
  });
}

main().catch((err) => {
  logger.error('Fatal error', err);
  process.exit(1);
});
