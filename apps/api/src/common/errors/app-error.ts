import { type ErrorCode, type FieldError } from '@wh/contracts';

/**
 * The only error type business code should throw for expected failures.
 * The global ProblemDetailsFilter turns it into an RFC 9457 response.
 * `detail` and `context` must never contain business values (prices, cell contents).
 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: FieldError[],
    readonly context?: Record<string, unknown>,
  ) {
    super(detail ?? title);
    this.name = 'AppError';
  }

  static unauthenticated(detail = 'Sign in to continue.'): AppError {
    return new AppError('UNAUTHENTICATED', 401, 'Authentication required', detail);
  }

  static forbidden(detail = "You don't have permission to do this."): AppError {
    return new AppError('FORBIDDEN', 403, 'Not allowed', detail);
  }

  /** Also used when a resource exists but the caller may not see it (prevents probing). */
  static notFound(what = 'resource'): AppError {
    return new AppError(
      'NOT_FOUND',
      404,
      'Not found',
      `The ${what} doesn't exist or you can't access it.`,
    );
  }

  static validation(errors: FieldError[], detail = 'Some fields are invalid.'): AppError {
    return new AppError('VALIDATION_FAILED', 422, 'Validation failed', detail, errors);
  }

  static conflict(detail: string, context?: Record<string, unknown>): AppError {
    return new AppError('VERSION_CONFLICT', 409, 'Conflict', detail, undefined, context);
  }

  static serviceUnavailable(
    detail = 'A required service is unavailable. Try again shortly.',
  ): AppError {
    return new AppError('SERVICE_UNAVAILABLE', 503, 'Service unavailable', detail);
  }
}
