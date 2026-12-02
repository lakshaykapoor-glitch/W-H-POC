import { z } from 'zod';

/**
 * Prefixed ULID, e.g. `prj_01JDX3K8Q2B7N4M5P6R7S8T9V0` (DATABASE_SCHEMA §1).
 * Clients must treat IDs as opaque strings.
 */
export const ID_PATTERN = /^[a-z]{2,5}_[0-9A-HJKMNP-TV-Z]{26}$/;
export const idSchema = (prefix: string) =>
  z
    .string()
    .regex(new RegExp(`^${prefix}_[0-9A-HJKMNP-TV-Z]{26}$`), `Expected a ${prefix}_ identifier`);

/**
 * Business numbers travel as decimal strings to avoid binary floating-point rounding
 * (API_DOCUMENTATION §2.2, PRD DA-09). Never convert these to JS numbers for arithmetic.
 */
export const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, 'Expected a decimal number written as a string, e.g. "600" or "0.12"');

export const isoDateTimeSchema = z.iso.datetime();

/** Cursor pagination envelope (API_DOCUMENTATION §2.3). */
export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(500).optional(),
});
