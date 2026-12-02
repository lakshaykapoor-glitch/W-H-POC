import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type Job, type JobEvent, TERMINAL_JOB_STATUSES, idSchema } from '@wh/contracts';
import { type AppUser, type Job as JobRow } from '@wh/db';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { CurrentPrincipal } from '../auth/decorators';
import { type Principal } from '../auth/principal';
import { ProjectAccessService } from '../common/access/project-access.service';
import { AppError } from '../common/errors/app-error';
import { REQUEST_ID_HEADER } from '../common/request-id';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { PrismaService } from '../database/prisma.service';
import { UsersService } from '../users/users.service';
import { toJobDto } from './job.mapper';

const POLL_MS = 500;
const HEARTBEAT_MS = 15_000;
const MAX_STREAM_MS = 10 * 60_000;
const jobIdPipe = new ZodValidationPipe(idSchema('job'));

/** Job status and progress (API_DOCUMENTATION §6.4, §2.5). */
@ApiTags('Jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly access: ProjectAccessService,
  ) {}

  private async load(user: AppUser, jobId: string): Promise<JobRow> {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) throw AppError.notFound('job');
    if (job.projectId) await this.access.require(user.id, job.projectId, 'viewer');
    else if (job.requestedBy !== user.id) throw AppError.notFound('job');
    return job;
  }

  @Get(':jobId')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('jobId', jobIdPipe) jobId: string,
  ): Promise<Job> {
    return toJobDto(await this.load(await this.users.resolve(principal), jobId));
  }

  /**
   * Server-Sent Events. Replays events after `Last-Event-ID`, then streams new ones until the
   * job ends. The browser reads this with fetch() so it can send the Authorization header.
   */
  @Get(':jobId/events')
  async events(
    @CurrentPrincipal() principal: Principal,
    @Param('jobId', jobIdPipe) jobId: string,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const user = await this.users.resolve(principal);
    await this.load(user, jobId);
    const lastHeader = request.headers['last-event-id'];
    let lastSeq = Number(Array.isArray(lastHeader) ? lastHeader[0] : lastHeader) || 0;

    reply.hijack();
    const out = reply.raw;
    out.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
      [REQUEST_ID_HEADER]: request.id,
    });

    let closed = false;
    request.raw.on('close', () => {
      closed = true;
    });
    const started = Date.now();
    let lastWrite = Date.now();

    try {
      while (!closed && Date.now() - started < MAX_STREAM_MS) {
        const job = await this.prisma.job.findUniqueOrThrow({ where: { id: jobId } });
        const events = await this.prisma.jobEvent.findMany({
          where: { jobId, seq: { gt: lastSeq } },
          orderBy: { seq: 'asc' },
        });
        const terminal = TERMINAL_JOB_STATUSES.includes(job.status as Job['status']);
        for (const [index, event] of events.entries()) {
          const isLast = terminal && index === events.length - 1;
          const payload: JobEvent = {
            jobId,
            seq: event.seq,
            stage: event.stage,
            progress: event.progress,
            message: event.message,
            status: (isLast ? job.status : 'running') as JobEvent['status'],
            payload: (event.payload as Record<string, unknown> | null) ?? null,
          };
          const type = isLast ? (job.status === 'succeeded' ? 'completed' : 'failed') : 'progress';
          out.write(`id: ${event.seq}\nevent: ${type}\ndata: ${JSON.stringify(payload)}\n\n`);
          lastSeq = event.seq;
          lastWrite = Date.now();
        }
        if (terminal) {
          if (events.length === 0) {
            // Reconnected after the end: report the final state once.
            const final: JobEvent = {
              jobId,
              seq: lastSeq,
              stage: job.stage ?? 'done',
              progress: job.progress,
              message: (job.error as { message?: string } | null)?.message ?? null,
              status: job.status as JobEvent['status'],
              payload: null,
            };
            const type = job.status === 'succeeded' ? 'completed' : 'failed';
            out.write(`event: ${type}\ndata: ${JSON.stringify(final)}\n\n`);
          }
          break;
        }
        if (Date.now() - lastWrite > HEARTBEAT_MS) {
          out.write(': heartbeat\n\n');
          lastWrite = Date.now();
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    } finally {
      out.end();
    }
  }
}
