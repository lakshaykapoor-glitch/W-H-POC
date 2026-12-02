import { type ExecutionContext, SetMetadata, createParamDecorator } from '@nestjs/common';
import { type FastifyRequest } from 'fastify';
import { AppError } from '../common/errors/app-error';
import { type Principal } from './principal';

export const IS_PUBLIC = 'auth:isPublic';

/** Marks a route as reachable without a token (health checks, auth bootstrap). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Injects the verified caller into a handler parameter. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal => {
    const request = ctx.switchToHttp().getRequest<FastifyRequest>();
    if (!request.principal) throw AppError.unauthenticated();
    return request.principal;
  },
);
