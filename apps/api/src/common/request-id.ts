import { type IncomingHttpHeaders } from 'node:http';
import { ulid } from 'ulid';

export const REQUEST_ID_HEADER = 'x-request-id';
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * Reuses a well-formed incoming `X-Request-Id` (from a proxy or the SPA) or creates a new one.
 * Anything malformed is replaced, so log lines can't be polluted with arbitrary text.
 */
export function generateRequestId(req: { headers: IncomingHttpHeaders }): string {
  const incoming = req.headers[REQUEST_ID_HEADER];
  const value = Array.isArray(incoming) ? incoming[0] : incoming;
  return value && SAFE_REQUEST_ID.test(value) ? value : `req_${ulid()}`;
}
