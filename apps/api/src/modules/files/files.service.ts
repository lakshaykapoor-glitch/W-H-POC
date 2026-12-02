import { Inject, Injectable, Logger } from '@nestjs/common';
import { type IngestJobData, type SourceFile, type UploadResponse } from '@wh/contracts';
import { type AppUser, newId } from '@wh/db';
import { type StorageService } from '@wh/storage';
import { ProjectAccessService } from '../../common/access/project-access.service';
import { AuditService } from '../../common/audit/audit.service';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../database/prisma.service';
import { toJobDto } from '../../jobs/job.mapper';
import { JobsService } from '../../jobs/jobs.service';
import { STORAGE } from '../../storage/storage.module';
import { toFileVersionDto } from './file-version.mapper';
import { countIssues } from './issue-counts';
import { type ReadUpload } from './upload-reader';

export interface UploadOptions {
  sourceFileId?: string;
  allowDuplicate: boolean;
  requestId: string;
}

/** Uploads and file versions (API_DOCUMENTATION §6.3). */
@Injectable()
export class FilesService {
  private readonly logger = new Logger('Files');

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly audit: AuditService,
    private readonly jobs: JobsService,
    @Inject(STORAGE) private readonly storage: StorageService,
  ) {}

  /**
   * Stores the original unchanged, records the file version and an ingest job, then enqueues
   * processing. The blob is written before the database rows, so no row ever points at a
   * missing file.
   */
  async upload(
    user: AppUser,
    projectId: string,
    file: ReadUpload,
    options: UploadOptions,
  ): Promise<UploadResponse> {
    await this.access.require(user.id, projectId, 'editor');

    if (!options.allowDuplicate) {
      const duplicate = await this.prisma.fileVersion.findFirst({
        where: { projectId, sha256: file.sha256, sourceFile: { deletedAt: null } },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError(
          'DUPLICATE_FILE',
          409,
          'This file was already uploaded',
          'An identical file is already in this opportunity.',
          undefined,
          { existingFileVersionId: duplicate.id },
        );
      }
    }

    let versionNo = 1;
    if (options.sourceFileId) {
      const source = await this.prisma.sourceFile.findFirst({
        where: { id: options.sourceFileId, projectId, deletedAt: null },
        select: {
          versions: { select: { versionNo: true }, orderBy: { versionNo: 'desc' }, take: 1 },
        },
      });
      if (!source) throw AppError.notFound('source file');
      versionNo = (source.versions[0]?.versionNo ?? 0) + 1;
    }

    const sourceFileId = options.sourceFileId ?? newId('sourceFile');
    const fileVersionId = newId('fileVersion');
    const jobId = newId('job');
    const blobKey = `${projectId}/${fileVersionId}/original.xlsx`;

    await this.storage.put('originals', blobKey, file.buffer, {
      contentType: file.mediaType,
      metadata: { projectId, fileVersionId },
    });

    const { version, job } = await this.prisma.$transaction(async (tx) => {
      if (!options.sourceFileId) {
        await tx.sourceFile.create({
          data: { id: sourceFileId, projectId, displayName: file.filename },
        });
      }
      const version = await tx.fileVersion.create({
        data: {
          id: fileVersionId,
          sourceFileId,
          projectId,
          versionNo,
          originalFilename: file.filename,
          mediaType: file.mediaType,
          sizeBytes: BigInt(file.buffer.length),
          sha256: file.sha256,
          blobKey,
          uploadedBy: user.id,
        },
      });
      const job = await tx.job.create({
        data: {
          id: jobId,
          type: 'ingest',
          projectId,
          target: { kind: 'file_version', id: fileVersionId },
          requestedBy: user.id,
        },
      });
      await tx.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
      await this.audit.record(
        {
          organizationId: user.organizationId,
          projectId,
          actorId: user.id,
          action: 'file.uploaded',
          targetType: 'file_version',
          targetId: fileVersionId,
          details: { sha256: file.sha256, sizeBytes: file.buffer.length, versionNo },
          requestId: options.requestId,
        },
        tx,
      );
      return { version, job };
    });

    const payload: IngestJobData = { jobId, fileVersionId };
    let finalJob = job;
    try {
      const pgbossJobId = await this.jobs.enqueue('ingest', payload, {
        singletonKey: fileVersionId,
      });
      finalJob = await this.prisma.job.update({ where: { id: jobId }, data: { pgbossJobId } });
    } catch (error) {
      this.logger.error({ err: error, jobId }, 'Could not enqueue ingest job');
      finalJob = await this.prisma.job.update({
        where: { id: jobId },
        data: {
          status: 'failed',
          finishedAt: new Date(),
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Processing could not start. Upload again.',
            errorId: newId('error'),
          },
        },
      });
    }

    return {
      fileVersion: toFileVersionDto(version, { id: user.id, displayName: user.displayName }),
      job: toJobDto(finalJob),
    };
  }

  async list(user: AppUser, projectId: string): Promise<SourceFile[]> {
    await this.access.require(user.id, projectId, 'viewer');
    const sources = await this.prisma.sourceFile.findMany({
      where: { projectId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: { versions: { orderBy: { versionNo: 'desc' } } },
    });
    const versionIds = sources.flatMap((s) => s.versions.map((v) => v.id));
    const counts = await countIssues(this.prisma, versionIds);
    const uploaderIds = [...new Set(sources.flatMap((s) => s.versions.map((v) => v.uploadedBy)))];
    const uploaders = new Map(
      (
        await this.prisma.appUser.findMany({
          where: { id: { in: uploaderIds } },
          select: { id: true, displayName: true },
        })
      ).map((u) => [u.id, u]),
    );
    return sources.map((s) => ({
      id: s.id,
      displayName: s.displayName,
      versions: s.versions.map((v) =>
        toFileVersionDto(
          v,
          uploaders.get(v.uploadedBy) ?? { id: v.uploadedBy, displayName: 'Unknown user' },
          counts.get(v.id),
        ),
      ),
    }));
  }
}
