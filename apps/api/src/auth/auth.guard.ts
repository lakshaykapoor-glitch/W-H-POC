import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type FastifyRequest } from 'fastify';
import { AppError } from '../common/errors/app-error';
import { IS_PUBLIC } from './decorators';
import { TOKEN_VERIFIER, type TokenVerifier } from './token-verifier';

/**
 * Global guard: every route requires a valid bearer token unless marked @Public().
 * Role and project-level checks (CASL policies) are layered on top in later milestones.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifier: TokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const header = request.headers.authorization;
    const match = header?.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) throw AppError.unauthenticated();

    request.principal = await this.verifier.verify(match[1]);
    return true;
  }
}
