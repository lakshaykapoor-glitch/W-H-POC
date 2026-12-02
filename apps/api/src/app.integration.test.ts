/**
 * In-process integration test of the HTTP layer: routing, prefix, auth guard (dev mode),
 * problem+json errors, request IDs and contract shapes. Database, queue and storage are
 * replaced by stubs, so this runs without docker. Full end-to-end tests use docker-compose.
 */
import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { authConfigSchema, healthSchema, meSchema, problemSchema } from '@wh/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'fatal',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  AUTH_MODE: 'dev',
  DEV_TENANT_ID: '00000000-0000-0000-0000-000000000001',
  DEV_USER_OID: '00000000-0000-0000-0000-000000000002',
  DEV_USER_EMAIL: 'dev.user@example.com',
  DEV_USER_NAME: 'Local Developer',
  DEV_USER_ROLES: 'SalesRep',
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_ROOT: '/tmp/wh-api-test-storage',
  SWAGGER_ENABLED: 'false',
});

const user = {
  id: 'usr_01JDX2A0B1C2D3E4F5G6H7J8K9',
  organizationId: 'org_01JDX2A0B1C2D3E4F5G6H7J8K9',
  entraObjectId: '00000000-0000-0000-0000-000000000002',
  email: 'dev.user@example.com',
  displayName: 'Local Developer',
  platformRoles: ['SalesRep'],
  preferences: { locale: 'en-GB' },
  status: 'active',
};

describe('API HTTP layer', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    // Imported after the env is set: modules read configuration when they are created.
    const { AppModule } = await import('./app.module');
    const { configureApp } = await import('./app.setup');
    const { APP_CONFIG } = await import('./config/config.module');
    const { PrismaService } = await import('./database/prisma.service');
    const { JobsService } = await import('./jobs/jobs.service');
    const { STORAGE } = await import('./storage/storage.module');
    const { generateRequestId } = await import('./common/request-id');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({
        ping: async () => undefined,
        organization: { findUnique: async () => ({ id: user.organizationId }) },
        appUser: { upsert: async () => user },
      })
      .overrideProvider(JobsService)
      .useValue({ ping: async () => undefined, enqueue: async () => 'job' })
      .overrideProvider(STORAGE)
      .useValue({ ping: async () => undefined })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ genReqId: generateRequestId, requestIdHeader: false }),
    );
    await configureApp(app, app.get(APP_CONFIG));
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('serves liveness and readiness outside the API prefix', async () => {
    const live = await app.inject({ method: 'GET', url: '/health/live' });
    expect(live.statusCode).toBe(200);
    const ready = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(ready.statusCode).toBe(200);
    expect(healthSchema.parse(ready.json()).checks).toEqual({
      database: 'ok',
      jobQueue: 'ok',
      storage: 'ok',
    });
  });

  it('returns the public auth configuration', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/auth/config' });
    expect(response.statusCode).toBe(200);
    expect(authConfigSchema.parse(response.json()).mode).toBe('dev');
  });

  it('rejects unauthenticated requests with problem+json and a request ID', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/me' });
    expect(response.statusCode).toBe(401);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(problemSchema.parse(response.json()).code).toBe('UNAUTHENTICATED');
    expect(response.headers['x-request-id']).toMatch(/^req_/);
  });

  it('returns the current user for a valid dev token', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { authorization: 'Bearer dev', 'x-request-id': 'client-req-12345' },
    });
    expect(response.statusCode).toBe(200);
    const me = meSchema.parse(response.json());
    expect(me.capabilities.canCreateProject).toBe(true);
    expect(response.headers['x-request-id']).toBe('client-req-12345');
  });

  it('answers unknown routes with a NOT_FOUND problem', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
      headers: { authorization: 'Bearer dev' },
    });
    expect(response.statusCode).toBe(404);
    expect(problemSchema.parse(response.json()).code).toBe('NOT_FOUND');
  });
});
