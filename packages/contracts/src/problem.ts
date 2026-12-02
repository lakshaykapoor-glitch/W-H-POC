import { z } from 'zod';

/**
 * Machine-readable error codes (API_DOCUMENTATION §4). Adding a code is an additive change;
 * renaming or removing one is a breaking change.
 */
export const ERROR_CODES = [
  'MALFORMED_REQUEST',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'DUPLICATE_FILE',
  'INVALID_STATE',
  'PRECONDITION_FAILED',
  'FILE_TOO_LARGE',
  'UNSUPPORTED_FILE_TYPE',
  'VALIDATION_FAILED',
  'BLOCKING_ISSUES',
  'UNREVIEWED_ITEMS',
  'MAPPING_NOT_CONFIRMED',
  'OPERATION_INVALID',
  'CHECKLIST_INCOMPLETE',
  'IDEMPOTENCY_KEY_REUSED',
  'LOCKED',
  'PRECONDITION_REQUIRED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'AI_UNAVAILABLE',
  'SERVICE_UNAVAILABLE',
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const fieldErrorSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string(),
});
export type FieldError = z.infer<typeof fieldErrorSchema>;

/** RFC 9457 problem details, as returned by every error response (API_DOCUMENTATION §3.1). */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: errorCodeSchema,
  detail: z.string().optional(),
  errorId: z.string(),
  instance: z.string().optional(),
  errors: z.array(fieldErrorSchema).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});
export type Problem = z.infer<typeof problemSchema>;

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';
