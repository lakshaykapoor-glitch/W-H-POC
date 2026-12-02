import { meSchema } from '@wh/contracts';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api-error';
import { createApiClient } from './client';

const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': type } });

describe('createApiClient', () => {
  it('turns problem+json responses into ApiError with the contract code', async () => {
    const client = createApiClient({
      baseUrl: '/api/v1',
      getAccessToken: async () => 'dev',
      fetchImpl: async () =>
        json(
          409,
          {
            type: 'urn:x',
            title: 'Conflict',
            status: 409,
            code: 'VERSION_CONFLICT',
            errorId: 'err_1',
          },
          'application/problem+json',
        ),
    });
    const error = await client.request('/me', { schema: meSchema }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('VERSION_CONFLICT');
  });

  it('rejects responses that do not match the contract', async () => {
    const client = createApiClient({
      baseUrl: '',
      getAccessToken: async () => null,
      fetchImpl: async () => json(200, { unexpected: true }),
    });
    await expect(client.request('/me', { schema: meSchema })).rejects.toMatchObject({
      code: 'UNEXPECTED_RESPONSE',
    });
  });

  it('sends the bearer token', async () => {
    let seen: string | null = null;
    const client = createApiClient({
      baseUrl: '',
      getAccessToken: async () => 'dev',
      fetchImpl: async (_url, init) => {
        seen = new Headers(init?.headers).get('authorization');
        return json(200, {
          id: 'usr_1',
          displayName: 'A',
          email: 'a@example.com',
          platformRoles: [],
          preferences: { locale: 'en-GB' },
          capabilities: {
            canCreateProject: false,
            canManageTemplates: false,
            canAdminister: false,
          },
        });
      },
    });
    await client.request('/me', { schema: meSchema });
    expect(seen).toBe('Bearer dev');
  });
});
