import { type PlatformRole } from '@wh/contracts';

/** The verified identity of the caller, taken from the access token. */
export interface Principal {
  tenantId: string;
  objectId: string;
  email: string;
  displayName: string;
  roles: PlatformRole[];
}

declare module 'fastify' {
  interface FastifyRequest {
    principal?: Principal;
  }
}
