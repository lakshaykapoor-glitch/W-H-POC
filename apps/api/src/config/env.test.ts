import { describe, expect, it } from 'vitest';
import { loadConfig } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  STORAGE_DRIVER: 'local',
};

const devAuth = {
  AUTH_MODE: 'dev',
  DEV_TENANT_ID: '00000000-0000-0000-0000-000000000001',
  DEV_USER_OID: '00000000-0000-0000-0000-000000000002',
  DEV_USER_EMAIL: 'dev.user@example.com',
  DEV_USER_NAME: 'Local Developer',
  DEV_USER_ROLES: 'SalesRep,NotARole',
};

describe('loadConfig', () => {
  it('loads a valid development configuration and drops unknown roles', () => {
    const config = loadConfig({ ...base, ...devAuth, NODE_ENV: 'development' });
    expect(config.auth.mode).toBe('dev');
    if (config.auth.mode === 'dev') expect(config.auth.user.roles).toEqual(['SalesRep']);
    expect(config.swaggerEnabled).toBe(true);
  });

  it('defaults to Entra auth and requires its settings', () => {
    expect(() => loadConfig({ ...base })).toThrow(/ENTRA_TENANT_ID is required/);
  });

  it('refuses dev auth in production', () => {
    expect(() => loadConfig({ ...base, ...devAuth, NODE_ENV: 'production' })).toThrow(
      /AUTH_MODE=dev is not allowed in production/,
    );
  });

  it('requires a connection string for Azure Blob storage', () => {
    expect(() => loadConfig({ ...base, ...devAuth, STORAGE_DRIVER: 'azure-blob' })).toThrow(
      /AZURE_STORAGE_CONNECTION_STRING/,
    );
  });
});
