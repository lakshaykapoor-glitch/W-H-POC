import { newId } from '@wh/db';
import { type Database } from './database.provider';

/**
 * Narrates a job for the user (ARCHITECTURE §17.2): every step writes a `job_event` that the
 * API streams over SSE. Messages are user-safe and contain counts, never business values.
 */
export class JobRun {
  private seq = 0;

  constructor(
    private readonly db: Database,
    readonly jobId: string,
  ) {}

  async start(): Promise<void> {
    const last = await this.db.jobEvent.findFirst({
      where: { jobId: this.jobId },
      orderBy: { seq: 'desc' },
      select: { seq: true },
    });
    this.seq = last?.seq ?? 0;
    await this.db.job.update({
      where: { id: this.jobId },
      data: { status: 'running', startedAt: new Date(), error: undefined },
    });
  }

  async progress(
    stage: string,
    progress: number,
    message: string,
    payload?: object,
  ): Promise<void> {
    this.seq += 1;
    await this.db.$transaction([
      this.db.jobEvent.create({
        data: {
          jobId: this.jobId,
          seq: this.seq,
          stage,
          progress,
          message,
          payload: payload ?? undefined,
        },
      }),
      this.db.job.update({ where: { id: this.jobId }, data: { stage, progress } }),
    ]);
  }

  async succeed(message: string, payload: object): Promise<void> {
    this.seq += 1;
    await this.db.$transaction([
      this.db.job.update({
        where: { id: this.jobId },
        data: { status: 'succeeded', stage: 'done', progress: 100, finishedAt: new Date() },
      }),
      this.db.jobEvent.create({
        data: { jobId: this.jobId, seq: this.seq, stage: 'done', progress: 100, message, payload },
      }),
    ]);
  }

  /** Ends the job as failed with a message the user can act on, plus an error ID for support. */
  async fail(code: string, message: string): Promise<string> {
    const errorId = newId('error');
    this.seq += 1;
    await this.db.$transaction([
      this.db.job.update({
        where: { id: this.jobId },
        data: { status: 'failed', finishedAt: new Date(), error: { code, message, errorId } },
      }),
      this.db.jobEvent.create({
        data: {
          jobId: this.jobId,
          seq: this.seq,
          stage: 'failed',
          progress: 100,
          message,
          payload: { code, errorId },
        },
      }),
    ]);
    return errorId;
  }
}
