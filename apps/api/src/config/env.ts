import { PLATFORM_ROLES, type PlatformRole } from '@wh/contracts';
import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );

const booleanString = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

/** Every environment variable the API reads, validated once at startup. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    CORS_ORIGINS: csv,
    SWAGGER_ENABLED: booleanString,

    DATABASE_URL: z.string().url(),

    AUTH_MODE: z.enum(['entra', 'dev']).default('entra'),
    ENTRA_TENANT_ID: z.string().optional(),
    ENTRA_API_AUDIENCE: z.string().optional(),
    ENTRA_SPA_CLIENT_ID: z.string().optional(),
    ENTRA_API_SCOPE: z.string().optional(),
    DEV_TENANT_ID: z.guid().optional(),
    DEV_USER_OID: z.guid().optional(),
    DEV_USER_EMAIL: z.string().email().optional(),
    DEV_USER_NAME: z.string().optional(),
    DEV_USER_ROLES: csv,

    STORAGE_DRIVER: z.enum(['local', 'azure-blob']).default('azure-blob'),
    STORAGE_LOCAL_ROOT: z.string().default('./.data/storage'),
    AZURE_STORAGE_CONNECTION_STRING: z.string().optional(),
    AZURE_STORAGE_CONTAINER_PREFIX: z
      .string()
      .regex(/^[a-z0-9-]{1,20}$/)
      .default('wh'),

    JOBS_SCHEMA: z
      .string()
      .regex(/^[a-z_]+$/)
      .default('pgboss'),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === 'dev' && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_MODE'],
        message: 'AUTH_MODE=dev is not allowed in production',
      });
    }
    if (env.AUTH_MODE === 'entra') {
      for (const key of [
        'ENTRA_TENANT_ID',
        'ENTRA_API_AUDIENCE',
        'ENTRA_SPA_CLIENT_ID',
        'ENTRA_API_SCOPE',
      ] as const) {
        if (!env[key])
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when AUTH_MODE=entra`,
          });
      }
    }
    if (env.AUTH_MODE === 'dev') {
      for (const key of [
        'DEV_TENANT_ID',
        'DEV_USER_OID',
        'DEV_USER_EMAIL',
        'DEV_USER_NAME',
      ] as const) {
        if (!env[key])
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when AUTH_MODE=dev`,
          });
      }
    }
    if (env.STORAGE_DRIVER === 'azure-blob' && !env.AZURE_STORAGE_CONNECTION_STRING) {
      ctx.addIssue({
        code: 'custom',
        path: ['AZURE_STORAGE_CONNECTION_STRING'],
        message: 'Required when STORAGE_DRIVER=azure-blob',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export interface AppConfig {
  nodeEnv: Env['NODE_ENV'];
  port: number;
  logLevel: Env['LOG_LEVEL'];
  corsOrigins: string[];
  swaggerEnabled: boolean;
  databaseUrl: string;
  auth:
    | { mode: 'entra'; tenantId: string; audience: string; spaClientId: string; apiScope: string }
    | {
        mode: 'dev';
        tenantId: string;
        user: { objectId: string; email: string; displayName: string; roles: PlatformRole[] };
      };
  storage:
    | { driver: 'local'; localRoot: string }
    | { driver: 'azure-blob'; connectionString: string; containerPrefix: string };
  jobs: { schema: string };
}

/** Parses `process.env`. Throws a readable error listing every invalid variable. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid API configuration:\n${lines.join('\n')}`);
  }
  const env = parsed.data;
  const knownRoles = env.DEV_USER_ROLES.filter((role): role is PlatformRole =>
    (PLATFORM_ROLES as readonly string[]).includes(role),
  );

  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    corsOrigins: env.CORS_ORIGINS,
    swaggerEnabled: env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production',
    databaseUrl: env.DATABASE_URL,
    auth:
      env.AUTH_MODE === 'entra'
        ? {
            mode: 'entra',
            tenantId: env.ENTRA_TENANT_ID!,
            audience: env.ENTRA_API_AUDIENCE!,
            spaClientId: env.ENTRA_SPA_CLIENT_ID!,
            apiScope: env.ENTRA_API_SCOPE!,
          }
        : {
            mode: 'dev',
            tenantId: env.DEV_TENANT_ID!,
            user: {
              objectId: env.DEV_USER_OID!,
              email: env.DEV_USER_EMAIL!,
              displayName: env.DEV_USER_NAME!,
              roles: knownRoles,
            },
          },
    storage:
      env.STORAGE_DRIVER === 'local'
        ? { driver: 'local', localRoot: env.STORAGE_LOCAL_ROOT }
        : {
            driver: 'azure-blob',
            connectionString: env.AZURE_STORAGE_CONNECTION_STRING!,
            containerPrefix: env.AZURE_STORAGE_CONTAINER_PREFIX,
          },
    jobs: { schema: env.JOBS_SCHEMA },
  };
}
