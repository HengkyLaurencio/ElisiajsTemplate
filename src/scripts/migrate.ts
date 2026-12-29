import { closeDatabases, databases } from '@common/db';
import { logger } from '@common/lib/logger';

// In order, stopping at the first failure. Databases already migrated stay migrated.
try {
  for (const [name, database] of Object.entries(databases)) {
    await database.migrate();
    logger.info({ database: name }, 'Migrations applied');
  }
} catch (err) {
  logger.fatal({ err }, 'Migration failed');
  process.exitCode = 1;
} finally {
  await closeDatabases();
}
