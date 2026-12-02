import { z } from 'zod';
import { decimalStringSchema } from './common';

/**
 * A business value extracted from a workbook (API_DOCUMENTATION §3.3).
 * "missing" is never the same as zero (PRD DA-12).
 */
export const valueSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('number'), number: decimalStringSchema }),
  z.object({
    type: z.literal('range'),
    min: decimalStringSchema,
    max: decimalStringSchema,
    rawText: z.string().optional(),
  }),
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({
    type: z.literal('missing'),
    reason: z.enum(['empty_cell', 'marked_not_available', 'marked_not_applicable']),
    rawText: z.string().optional(),
  }),
  z.object({ type: z.literal('error'), error: z.string() }),
]);
export type Value = z.infer<typeof valueSchema>;

export const QUALIFIER_KINDS = [
  'maximum',
  'minimum',
  'up_to',
  'approximate',
  'typical',
  'measured_average',
  'estimate',
  'configuration_dependent',
  'note',
  'other',
] as const;

export const qualifierSchema = z.object({
  kind: z.enum(QUALIFIER_KINDS),
  text: z.string(),
  sourceCell: z.string().optional(),
});
export type Qualifier = z.infer<typeof qualifierSchema>;
