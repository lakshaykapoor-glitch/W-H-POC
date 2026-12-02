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
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const TERMINAL_JOB_STATUSES: readonly JobStatus[] = ['succeeded', 'failed', 'cancelled'];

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

/** One Server-Sent Event payload on `GET /jobs/{id}/events` (API_DOCUMENTATION §2.5). */
export const jobEventSchema = z.object({
  jobId: z.string(),
  seq: z.number().int(),
  stage: z.string(),
  progress: z.number().int(),
  message: z.string().nullable(),
  status: jobStatusSchema,
  payload: z.record(z.string(), z.unknown()).nullable(),
});
export type JobEvent = z.infer<typeof jobEventSchema>;

/** Payload the API enqueues for the worker's ingest processor. */
export const ingestJobDataSchema = z.object({ jobId: z.string(), fileVersionId: z.string() });
export type IngestJobData = z.infer<typeof ingestJobDataSchema>;
