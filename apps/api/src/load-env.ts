import { existsSync } from 'node:fs';

/**
 * Local development convenience: load `.env` from the working directory if present.
 * Must be the first import in main.ts. Production receives configuration from the platform
 * (environment variables / key vault), never from a file in the image.
 */
if (existsSync('.env') && process.env.NODE_ENV !== 'production') {
  process.loadEnvFile('.env');
}
