import { type z } from 'zod';
import { ApiError } from './api-error';

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns a bearer token, or null for unauthenticated calls. */
  getAccessToken: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export interface RequestOptions<S extends z.ZodType> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Response schema from @wh/contracts; responses that don't match are rejected. */
  schema: S;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

/**
 * Minimal typed client. Replaced by the OpenAPI-generated client in M1; the error handling
 * contract (ApiError with problem+json) stays the same.
 */
export function createApiClient(options: ApiClientOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request<S extends z.ZodType>(
    path: string,
    req: RequestOptions<S>,
  ): Promise<z.infer<S>> {
    const token = await options.getAccessToken();
    const headers: Record<string, string> = { accept: 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    if (req.body !== undefined) headers['content-type'] = 'application/json';
    if (req.idempotencyKey) headers['idempotency-key'] = req.idempotencyKey;

    let response: Response;
    try {
      response = await fetchImpl(`${options.baseUrl}${path}`, {
        method: req.method ?? 'GET',
        headers,
        body: req.body === undefined ? undefined : JSON.stringify(req.body),
        signal: req.signal,
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the server. Check your connection.");
    }

    if (!response.ok) throw await ApiError.fromResponse(response);

    const parsed = req.schema.safeParse(
      response.status === 204 ? undefined : await response.json(),
    );
    if (!parsed.success) {
      throw new ApiError(
        response.status,
        'UNEXPECTED_RESPONSE',
        'The server response did not match the contract.',
      );
    }
    return parsed.data;
  }

  return { request };
}

export type ApiClient = ReturnType<typeof createApiClient>;
