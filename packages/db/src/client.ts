import { PrismaClient } from '@prisma/client';

export interface DbClientOptions {
  databaseUrl: string;
  /** Log slow queries and warnings; never log query parameters (they can hold business data). */
  logWarnings?: boolean;
}

export function createDbClient(options: DbClientOptions): PrismaClient {
  return new PrismaClient({
    datasourceUrl: options.databaseUrl,
    log: options.logWarnings ? ['warn', 'error'] : ['error'],
  });
}
