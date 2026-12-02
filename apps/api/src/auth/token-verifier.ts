import { PLATFORM_ROLES, type PlatformRole } from '@wh/contracts';
import { type JWTPayload, createRemoteJWKSet, jwtVerify } from 'jose';
import { type AppConfig } from '../config/env';
import { AppError } from '../common/errors/app-error';
import { type Principal } from './principal';

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

export interface TokenVerifier {
  readonly mode: 'entra' | 'dev';
  verify(token: string): Promise<Principal>;
}

const toRoles = (value: unknown): PlatformRole[] =>
  Array.isArray(value)
    ? value.filter((role): role is PlatformRole =>
        (PLATFORM_ROLES as readonly string[]).includes(role as string),
      )
    : [];

/**
 * Validates Microsoft Entra ID v2 access tokens: signature (tenant JWKS), issuer, audience,
 * expiry and tenant. Roles come from the app roles assigned in Entra (ARCHITECTURE §18).
 */
export class EntraTokenVerifier implements TokenVerifier {
  readonly mode = 'entra' as const;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly issuer: string;

  constructor(private readonly config: { tenantId: string; audience: string }) {
    this.jwks = createRemoteJWKSet(
      new URL(`https://login.microsoftonline.com/${config.tenantId}/discovery/v2.0/keys`),
    );
    this.issuer = `https://login.microsoftonline.com/${config.tenantId}/v2.0`;
  }

  async verify(token: string): Promise<Principal> {
    let payload: JWTPayload;
    try {
      ({ payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
        audience: this.config.audience,
        clockTolerance: 30,
      }));
    } catch {
      throw AppError.unauthenticated('Your session is invalid or has expired. Sign in again.');
    }
    const claims = payload as JWTPayload & Record<string, unknown>;
    if (claims.tid !== this.config.tenantId || typeof claims.oid !== 'string') {
      throw AppError.unauthenticated('This account is not from the expected organisation.');
    }
    return {
      tenantId: claims.tid,
      objectId: claims.oid,
      email: String(claims.preferred_username ?? claims.email ?? claims.upn ?? ''),
      displayName: String(claims.name ?? claims.preferred_username ?? 'Unknown user'),
      roles: toRoles(claims.roles),
    };
  }
}

/**
 * Local development only: accepts the literal token "dev" and returns the configured developer.
 * The configuration schema refuses AUTH_MODE=dev when NODE_ENV=production.
 */
export class DevTokenVerifier implements TokenVerifier {
  readonly mode = 'dev' as const;

  constructor(private readonly config: Extract<AppConfig['auth'], { mode: 'dev' }>) {}

  async verify(token: string): Promise<Principal> {
    if (token !== 'dev')
      throw AppError.unauthenticated('Use the token "dev" in local development mode.');
    return {
      tenantId: this.config.tenantId,
      objectId: this.config.user.objectId,
      email: this.config.user.email,
      displayName: this.config.user.displayName,
      roles: this.config.user.roles,
    };
  }
}

export function createTokenVerifier(config: AppConfig): TokenVerifier {
  return config.auth.mode === 'entra'
    ? new EntraTokenVerifier({ tenantId: config.auth.tenantId, audience: config.auth.audience })
    : new DevTokenVerifier(config.auth);
}
