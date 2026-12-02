import { z } from 'zod';

export const JOB_TYPES = [
  'ingest',
  'ai_mapping',
  'deck_compose',
  'ai_edit',
  'export',
  'preview',
  'refresh',
  'maintenance',
] as const;
export const jobTypeSchema = z.enum(JOB_TYPES);

export const JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;
export const jobStatusSchema = z.enum(JOB_STATUSES);

/** Business-level job record (API_DOCUMENTATION §3.2). */
export const jobSchema = z.object({
  id: z.string(),
  type: jobTypeSchema,
  status: jobStatusSchema,
  progress: z.number().int().min(0).max(100),
  stage: z.string().nullable(),
  target: z.object({ kind: z.string(), id: z.string() }),
  error: z.object({ code: z.string(), message: z.string(), errorId: z.string() }).nullable(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type Job = z.infer<typeof jobSchema>;
