import { describe, expect, it } from 'vitest';
import { AppError } from '../common/errors/app-error';
import { DevTokenVerifier } from './token-verifier';

const verifier = new DevTokenVerifier({
  mode: 'dev',
  tenantId: '00000000-0000-0000-0000-000000000001',
  user: {
    objectId: '00000000-0000-0000-0000-000000000002',
    email: 'dev.user@example.com',
    displayName: 'Local Developer',
    roles: ['SalesRep'],
  },
});

describe('DevTokenVerifier', () => {
  it('accepts only the literal dev token', async () => {
    await expect(verifier.verify('dev')).resolves.toMatchObject({ email: 'dev.user@example.com' });
    await expect(verifier.verify('anything-else')).rejects.toBeInstanceOf(AppError);
  });
});
