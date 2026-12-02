import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { type Observable, from, mergeMap, of } from 'rxjs';
import { PrismaService } from '../../database/prisma.service';
import { AppError } from '../errors/app-error';

const IDEMPOTENT = 'http:idempotent';
const KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;
const TTL_MS = 24 * 60 * 60 * 1000;

/** Marks a create endpoint as requiring an `Idempotency-Key` header (API_DOCUMENTATION §2.1 🔁). */
export const Idempotent = () => SetMetadata(IDEMPOTENT, true);

/**
 * Replays the original response for a repeated key with the same request; rejects the same key
 * with a different request. Protects against double clicks and client retries creating duplicates.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (!this.reflector.get<boolean>(IDEMPOTENT, context.getHandler())) return next.handle();

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const reply = context.switchToHttp().getResponse<FastifyReply>();
    const header = request.headers['idempotency-key'];
    const key = Array.isArray(header) ? header[0] : header;
    if (!key || !KEY_PATTERN.test(key)) {
      throw new AppError(
        'PRECONDITION_REQUIRED',
        428,
        'Idempotency key required',
        'Send an Idempotency-Key header (8–100 letters, digits, - or _).',
      );
    }
    const recordKey = `${request.principal?.objectId ?? 'anonymous'}:${key}`;
    // Multipart bodies are streamed, so their size stands in for the body.
    const body = request.isMultipart()
      ? String(request.headers['content-length'] ?? '')
      : JSON.stringify(request.body ?? null);
    const requestHash = createHash('sha256')
      .update(`${request.method} ${request.url} ${body}`)
      .digest('hex');

    const existing = await this.prisma.idempotencyRecord.findUnique({ where: { key: recordKey } });
    if (existing && Date.now() - existing.createdAt.getTime() < TTL_MS) {
      if (existing.requestHash !== requestHash) {
        throw new AppError(
          'IDEMPOTENCY_KEY_REUSED',
          422,
          'Idempotency key already used',
          'This key was used for a different request.',
        );
      }
      void reply.status(existing.responseStatus);
      return of(existing.responseBody);
    }

    return next.handle().pipe(
      mergeMap((responseBody) =>
        from(
          this.prisma.idempotencyRecord
            .upsert({
              where: { key: recordKey },
              create: {
                key: recordKey,
                requestHash,
                responseStatus: reply.statusCode,
                responseBody: (responseBody ?? null) as object,
              },
              update: {
                requestHash,
                responseStatus: reply.statusCode,
                responseBody: (responseBody ?? null) as object,
                createdAt: new Date(),
              },
            })
            .then(() => responseBody),
        ),
      ),
    );
  }
}
