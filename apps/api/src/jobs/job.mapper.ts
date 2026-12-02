import { type Job } from '@wh/contracts';
import { type Job as JobRow } from '@wh/db';

export function toJobDto(row: JobRow): Job {
  return {
    id: row.id,
    type: row.type as Job['type'],
    status: row.status as Job['status'],
    progress: row.progress,
    stage: row.stage,
    target: row.target as Job['target'],
    error: (row.error as Job['error']) ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
  };
}
