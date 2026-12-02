import { type StorageConfig } from '@wh/storage';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    DATABASE_URL: z.string().url(),
    JOBS_SCHEMA: z
      .string()
      .regex(/^[a-z_]+$/)
      .default('pgboss'),
    DOC_ENGINE_URL: z.string().url(),
    DOC_ENGINE_SERVICE_TOKEN: z.string().min(16, 'Use a token of at least 16 characters'),
    RENDERER_URL: z.string().url().optional(),
    STORAGE_DRIVER: z.enum(['local', 'azure-blob']).default('azure-blob'),
    STORAGE_LOCAL_ROOT: z.string().default('./.data/storage'),
    AZURE_STORAGE_CONNECTION_STRING: z.string().optional(),
    AZURE_STORAGE_CONTAINER_PREFIX: z.string().default('wh'),
  })
  .refine((env) => env.STORAGE_DRIVER !== 'azure-blob' || !!env.AZURE_STORAGE_CONNECTION_STRING, {
    path: ['AZURE_STORAGE_CONNECTION_STRING'],
    message: 'Required when STORAGE_DRIVER=azure-blob',
  });

export interface WorkerConfig {
  nodeEnv: 'development' | 'test' | 'production';
  logLevel: string;
  databaseUrl: string;
  jobsSchema: string;
  docEngine: { url: string; serviceToken: string };
  rendererUrl?: string;
  storage: StorageConfig;
}

export const WORKER_CONFIG = Symbol('WORKER_CONFIG');

export function loadWorkerConfig(source: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid worker configuration:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  return {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    jobsSchema: env.JOBS_SCHEMA,
    docEngine: { url: env.DOC_ENGINE_URL, serviceToken: env.DOC_ENGINE_SERVICE_TOKEN },
    rendererUrl: env.RENDERER_URL,
    storage:
      env.STORAGE_DRIVER === 'local'
        ? { driver: 'local', localRoot: env.STORAGE_LOCAL_ROOT }
        : {
            driver: 'azure-blob',
            connectionString: env.AZURE_STORAGE_CONNECTION_STRING!,
            containerPrefix: env.AZURE_STORAGE_CONTAINER_PREFIX,
          },
  };
}
