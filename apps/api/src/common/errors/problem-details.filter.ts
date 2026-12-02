import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { type ErrorCode, PROBLEM_CONTENT_TYPE, type Problem } from '@wh/contracts';
import { newId } from '@wh/db';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from './app-error';

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: 'MALFORMED_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'VERSION_CONFLICT',
  412: 'PRECONDITION_FAILED',
  413: 'FILE_TOO_LARGE',
  415: 'UNSUPPORTED_FILE_TYPE',
  422: 'VALIDATION_FAILED',
  423: 'LOCKED',
  428: 'PRECONDITION_REQUIRED',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const problemType = (code: ErrorCode) => `urn:wh:problem:${code.toLowerCase().replace(/_/g, '-')}`;

/**
 * Converts every error into an RFC 9457 problem response with an `errorId` the user can quote.
 * Unexpected errors are logged with their stack under that ID; the response reveals nothing internal.
 */
export function toProblem(error: unknown, instance?: string): Problem {
  const errorId = newId('error');

  if (error instanceof AppError) {
    return {
      type: problemType(error.code),
      title: error.title,
      status: error.status,
      code: error.code,
      detail: error.detail,
      errorId,
      instance,
      errors: error.errors,
      context: error.context,
    };
  }

  if (error instanceof ZodError) {
    return {
      type: problemType('VALIDATION_FAILED'),
      title: 'Validation failed',
      status: 422,
      code: 'VALIDATION_FAILED',
      detail: 'Some fields are invalid.',
      errorId,
      instance,
      errors: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        code: issue.code,
        message: issue.message,
      })),
    };
  }

  // Nest HTTP exceptions (e.g. unknown route) and Fastify errors that carry a status code.
  const status =
    error instanceof HttpException
      ? error.getStatus()
      : typeof (error as { statusCode?: unknown })?.statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

  if (status < 500) {
    const code = STATUS_TO_CODE[status] ?? 'MALFORMED_REQUEST';
    return {
      type: problemType(code),
      title: status === 404 ? 'Not found' : 'Request could not be processed',
      status,
      code,
      detail: status === 404 ? 'There is nothing at this address.' : undefined,
      errorId,
      instance,
    };
  }

  return {
    type: problemType('INTERNAL_ERROR'),
    title: 'Something went wrong',
    status: 500,
    code: 'INTERNAL_ERROR',
    detail: 'An unexpected error occurred. Quote the error ID when contacting support.',
    errorId,
    instance,
  };
}

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const problem = toProblem(error, request.url);

    if (problem.status >= 500) {
      this.logger.error(
        { errorId: problem.errorId, requestId: request.id, err: error },
        'Unhandled error',
      );
    } else {
      this.logger.debug(
        { errorId: problem.errorId, requestId: request.id, code: problem.code },
        'Request rejected',
      );
    }

    void reply.status(problem.status).header('content-type', PROBLEM_CONTENT_TYPE).send(problem);
  }
}
