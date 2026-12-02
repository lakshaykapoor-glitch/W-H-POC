import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { type IngestJobData, ingestJobDataSchema } from '@wh/contracts';
import { type Prisma, newId } from '@wh/db';
import { DocEngineClient, DocEngineError, type ExtractResult } from '../clients/doc-engine.client';
import { QueueProvider } from '../queue.provider';
import { Database } from '../runtime/database.provider';
import { JobRun } from '../runtime/job-run';
import { MalwareScanner } from '../runtime/malware-scanner';

/**
 * Ingest job (ARCHITECTURE §4.3 stages 2–4): security check → extraction by the document engine
 * → store sheets, tables and findings. Everything extracted is stored in one transaction, so a
 * file version is either fully extracted or not at all.
 */
@Injectable()
export class IngestProcessor implements OnApplicationBootstrap {
  private readonly logger = new Logger('Ingest');

  constructor(
    private readonly queueProvider: QueueProvider,
    private readonly db: Database,
    private readonly docEngine: DocEngineClient,
    private readonly scanner: MalwareScanner,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queueProvider.queue.start();
    await this.queueProvider.queue.work<IngestJobData>('ingest', (data) => this.process(data));
  }

  async process(raw: IngestJobData): Promise<void> {
    const { jobId, fileVersionId } = ingestJobDataSchema.parse(raw);
    const version = await this.db.fileVersion.findUnique({ where: { id: fileVersionId } });
    if (!version) {
      this.logger.warn({ jobId, fileVersionId }, 'File version no longer exists');
      return;
    }
    const run = new JobRun(this.db, jobId);
    if (version.status === 'extracted') {
      // Re-delivered job (e.g. after a worker restart): the work is already done.
      await run.succeed('Already processed', { fileVersionId });
      return;
    }

    await run.start();
    try {
      await run.progress('scan', 10, 'Security check');
      const scan = await this.scanner.scan(fileVersionId);
      if (!scan.clean) {
        await this.db.fileVersion.update({
          where: { id: fileVersionId },
          data: { status: 'rejected', statusReason: 'The security check flagged this file.' },
        });
        await run.fail(
          'MALWARE_DETECTED',
          'The security check flagged this file. It has been quarantined.',
        );
        return;
      }
      await this.db.fileVersion.update({
        where: { id: fileVersionId },
        data: { status: 'scanned', scannedAt: new Date() },
      });
      await run.progress('scan', 20, 'Security check passed · macros are never run');

      await run.progress('extract', 30, 'Reading the workbook');
      const result = await this.docEngine.extractWorkbook({
        fileVersionId,
        sourceKey: version.blobKey,
        outputKeyPrefix: `${version.projectId}/${fileVersionId}`,
      });
      const summary = result.workbookSummary;
      await run.progress(
        'extract',
        70,
        `Read ${summary.sheetCount} sheets · ${summary.formulaCount} formulas · ${result.regions.length} tables`,
      );

      await this.store(fileVersionId, version.projectId, version.sourceFileId, result);
      const counts = countBySeverity(result.issues);
      await run.progress('validate', 90, `Checked values · ${result.issues.length} findings`);
      await run.succeed(
        counts.needsYou > 0
          ? `Ready · ${counts.needsYou} findings need you`
          : 'Ready · nothing needs you',
        { fileVersionId, issueCounts: counts },
      );
    } catch (error) {
      if (error instanceof DocEngineError && error.isFileProblem) {
        await this.db.fileVersion.update({
          where: { id: fileVersionId },
          data: { status: 'failed', statusReason: error.detail },
        });
        await run.fail(error.code, error.detail);
        return;
      }
      // Unexpected: keep internals in the logs; tell the user something actionable.
      const errorId = await run.fail(
        'PROCESSING_FAILED',
        'Processing failed. Upload the file again.',
      );
      await this.db.fileVersion.update({
        where: { id: fileVersionId },
        data: { status: 'failed', statusReason: 'Processing failed. Upload the file again.' },
      });
      this.logger.error({ err: error, jobId, fileVersionId, errorId }, 'Ingest failed');
    }
  }

  private async store(
    fileVersionId: string,
    projectId: string,
    sourceFileId: string,
    result: ExtractResult,
  ): Promise<void> {
    const worksheetIds = new Map(result.sheets.map((s) => [s.index, newId('worksheet')]));
    await this.db.$transaction(async (tx) => {
      // A retried job may find leftovers from an earlier attempt; the extraction replaces them.
      await tx.validationIssue.deleteMany({ where: { fileVersionId } });
      await tx.region.deleteMany({ where: { fileVersionId } });
      await tx.worksheet.deleteMany({ where: { fileVersionId } });

      await tx.worksheet.createMany({
        data: result.sheets.map((s) => ({
          id: worksheetIds.get(s.index)!,
          fileVersionId,
          sheetIndex: s.index,
          name: s.name,
          visibility: s.visibility,
          usedRange: s.usedRange,
          stats: s.stats as Prisma.InputJsonObject,
        })),
      });
      await tx.region.createMany({
        data: result.regions.map((r) => ({
          id: newId('region'),
          worksheetId: worksheetIds.get(r.sheetIndex)!,
          fileVersionId,
          range: r.range,
          layout: r.layout,
          confidence: r.confidence,
          structure: r.structure as Prisma.InputJsonObject,
        })),
      });
      await tx.validationIssue.createMany({
        data: result.issues.map((i) => ({
          id: newId('issue'),
          fileVersionId,
          ruleId: i.ruleId,
          severity: i.severity,
          location: i.location,
          related: i.related,
          message: i.message,
          details: i.details as Prisma.InputJsonObject,
        })),
      });
      await tx.fileVersion.update({
        where: { id: fileVersionId },
        data: {
          status: 'extracted',
          statusReason: null,
          flags: result.flags as Prisma.InputJsonObject,
          workbookSummary: result.workbookSummary as Prisma.InputJsonObject,
          rawLayerKey: result.rawLayerKey,
          engineVersion: result.engineVersion,
          extractedAt: new Date(),
        },
      });
      await tx.sourceFile.update({
        where: { id: sourceFileId },
        data: { currentVersionId: fileVersionId },
      });
      await tx.project.update({ where: { id: projectId }, data: { updatedAt: new Date() } });
    });
  }
}

export function countBySeverity(issues: { severity: string }[]): {
  blocking: number;
  warning: number;
  info: number;
  needsYou: number;
} {
  const blocking = issues.filter((i) => i.severity === 'blocking').length;
  const warning = issues.filter((i) => i.severity === 'warning').length;
  const info = issues.filter((i) => i.severity === 'info').length;
  return { blocking, warning, info, needsYou: blocking + warning };
}
