import { existsSync } from 'node:fs';

/**
 * Local development convenience: load `.env` from the working directory if present.
 * Must be the first import in main.ts (the worker module reads its config on import).
 */
if (existsSync('.env') && process.env.NODE_ENV !== 'production') {
  process.loadEnvFile('.env');
}
