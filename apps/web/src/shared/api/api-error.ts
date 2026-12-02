import { type ErrorCode, type Problem, problemSchema } from '@wh/contracts';

/** Error thrown by the API client. UI code reads `code` and `problem` — never parses messages. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR' | 'UNEXPECTED_RESPONSE';
  readonly problem?: Problem;

  constructor(status: number, code: ApiError['code'], message: string, problem?: Problem) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.problem = problem;
  }

  /** Builds an ApiError from a non-2xx response, using the problem+json body when present. */
  static async fromResponse(response: Response): Promise<ApiError> {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    const parsed = problemSchema.safeParse(body);
    if (parsed.success) {
      return new ApiError(
        response.status,
        parsed.data.code,
        parsed.data.detail ?? parsed.data.title,
        parsed.data,
      );
    }
    return new ApiError(
      response.status,
      'UNEXPECTED_RESPONSE',
      `Unexpected response (HTTP ${response.status})`,
    );
  }
}
