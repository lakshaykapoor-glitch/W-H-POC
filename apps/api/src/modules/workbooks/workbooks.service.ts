import { Inject, Injectable } from '@nestjs/common';
import {
  type CellsResponse,
  type FileVersion,
  type Issue,
  type IssueDecisionRequest,
  type IssuesResponse,
  type ProjectRole,
  type Region,
  type Worksheet,
} from '@wh/contracts';
import { type AppUser, type FileVersion as FileVersionRow, type Prisma } from '@wh/db';
import { type StorageService } from '@wh/storage';
import { ProjectAccessService } from '../../common/access/project-access.service';
import { AuditService } from '../../common/audit/audit.service';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../database/prisma.service';
import { STORAGE } from '../../storage/storage.module';
import { EMPTY_COUNTS, toFileVersionDto } from '../files/file-version.mapper';
import { countIssues } from '../files/issue-counts';
import { RawLayerCache, parseRange } from './raw-layer';

const MAX_CELLS_PER_REQUEST = 5000;

type IssueRow = Prisma.ValidationIssueGetPayload<object>;

function toIssueDto(row: IssueRow): Issue {
  return {
    id: row.id,
    ruleId: row.ruleId,
    severity: row.severity as Issue['severity'],
    location: row.location as Issue['location'],
    related: row.related as string[],
    message: row.message,
    details: row.details as Record<string, unknown>,
    status: row.status as Issue['status'],
    decision: (row.decision as Issue['decision']) ?? null,
  };
}

/** Data Studio: workbook structure, cells, tables and findings (API_DOCUMENTATION §6.5). */
@Injectable()
export class WorkbooksService {
  private readonly rawLayers: RawLayerCache;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly audit: AuditService,
    @Inject(STORAGE) storage: StorageService,
  ) {
    this.rawLayers = new RawLayerCache(storage);
  }

  private async fileVersion(user: AppUser, id: string, role: ProjectRole): Promise<FileVersionRow> {
    const row = await this.prisma.fileVersion.findUnique({ where: { id } });
    if (!row) throw AppError.notFound('file');
    await this.access.require(user.id, row.projectId, role);
    return row;
  }

  async getFileVersion(user: AppUser, id: string): Promise<FileVersion> {
    const row = await this.fileVersion(user, id, 'viewer');
    const uploader = await this.prisma.appUser.findUnique({
      where: { id: row.uploadedBy },
      select: { id: true, displayName: true },
    });
    const counts = await countIssues(this.prisma, [row.id]);
    return toFileVersionDto(
      row,
      uploader ?? { id: row.uploadedBy, displayName: 'Unknown user' },
      counts.get(row.id) ?? EMPTY_COUNTS,
    );
  }

  async sheets(user: AppUser, fileVersionId: string): Promise<Worksheet[]> {
    await this.fileVersion(user, fileVersionId, 'viewer');
    const rows = await this.prisma.worksheet.findMany({
      where: { fileVersionId },
      orderBy: { sheetIndex: 'asc' },
    });
    return rows.map((w) => ({
      id: w.id,
      index: w.sheetIndex,
      name: w.name,
      visibility: w.visibility as Worksheet['visibility'],
      usedRange: w.usedRange,
      stats: w.stats as Record<string, unknown>,
    }));
  }

  async cells(
    user: AppUser,
    fileVersionId: string,
    sheetId: string,
    range: string,
  ): Promise<CellsResponse> {
    const version = await this.fileVersion(user, fileVersionId, 'viewer');
    const sheet = await this.prisma.worksheet.findFirst({ where: { id: sheetId, fileVersionId } });
    if (!sheet) throw AppError.notFound('sheet');
    if (version.status !== 'extracted' || !version.rawLayerKey) {
      throw new AppError(
        'INVALID_STATE',
        409,
        'Not ready yet',
        'The workbook is still being processed.',
      );
    }
    const { r1, c1, r2, c2 } = parseRange(range);
    if ((r2 - r1 + 1) * (c2 - c1 + 1) > MAX_CELLS_PER_REQUEST) {
      throw AppError.validation([
        {
          path: 'range',
          code: 'too_big',
          message: `Request at most ${MAX_CELLS_PER_REQUEST} cells at a time.`,
        },
      ]);
    }
    const layer = await this.rawLayers.get(version.rawLayerKey);
    const raw = layer.sheets.find((s) => s.index === sheet.sheetIndex);
    if (!raw) throw AppError.notFound('sheet');
    const inside = (row: number, col: number) => row >= r1 && row <= r2 && col >= c1 && col <= c2;
    return {
      sheet: raw.name,
      range,
      merges: raw.merges.filter((m) => {
        const b = parseRange(m);
        return b.r1 <= r2 && b.r2 >= r1 && b.c1 <= c2 && b.c2 >= c1;
      }),
      hiddenRows: raw.hiddenRows.filter((r) => r >= r1 && r <= r2),
      hiddenCols: raw.hiddenCols.filter((c) => c >= c1 && c <= c2),
      cells: raw.cells.filter((c) => inside(c.row, c.col)),
    };
  }

  async regions(user: AppUser, fileVersionId: string): Promise<Region[]> {
    await this.fileVersion(user, fileVersionId, 'viewer');
    const rows = await this.prisma.region.findMany({
      where: { fileVersionId },
      include: { worksheet: { select: { name: true, sheetIndex: true } } },
      orderBy: [{ worksheet: { sheetIndex: 'asc' } }, { range: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      worksheetId: r.worksheetId,
      sheetName: r.worksheet.name,
      range: r.range,
      layout: r.layout as Region['layout'],
      confidence: r.confidence,
      origin: r.origin as Region['origin'],
      selected: r.selected,
      revision: r.revision,
      structure: r.structure as Record<string, unknown>,
    }));
  }

  /** Include or exclude a detected table. Changing its range arrives with region editing (later). */
  async setRegionSelected(
    user: AppUser,
    regionId: string,
    selected: boolean,
    requestId: string,
  ): Promise<Region> {
    const region = await this.prisma.region.findUnique({ where: { id: regionId } });
    if (!region) throw AppError.notFound('table');
    await this.fileVersion(user, region.fileVersionId, 'editor');
    await this.prisma.region.update({
      where: { id: regionId },
      data: { selected, revision: { increment: 1 } },
    });
    await this.audit.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: selected ? 'region.included' : 'region.excluded',
      targetType: 'region',
      targetId: regionId,
      requestId,
    });
    const regions = await this.regions(user, region.fileVersionId);
    return regions.find((r) => r.id === regionId)!;
  }

  async issues(
    user: AppUser,
    fileVersionId: string,
    filter: { status?: Issue['status']; severity?: Issue['severity'] },
  ): Promise<IssuesResponse> {
    await this.fileVersion(user, fileVersionId, 'viewer');
    const rows = await this.prisma.validationIssue.findMany({
      where: { fileVersionId, status: filter.status, severity: filter.severity },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const counts = await countIssues(this.prisma, [fileVersionId]);
    return { items: rows.map(toIssueDto), counts: counts.get(fileVersionId) ?? EMPTY_COUNTS };
  }

  /**
   * Records the user's decision on a finding. Blocking findings must be resolved, not just
   * acknowledged; interpretations must state the value chosen.
   */
  async decide(
    user: AppUser,
    issueId: string,
    decision: IssueDecisionRequest,
    requestId: string,
  ): Promise<Issue> {
    const issue = await this.prisma.validationIssue.findUnique({ where: { id: issueId } });
    if (!issue) throw AppError.notFound('finding');
    const version = await this.fileVersion(user, issue.fileVersionId, 'editor');
    if (issue.severity === 'blocking' && decision.action === 'acknowledge') {
      throw AppError.validation(
        [
          {
            path: 'action',
            code: 'not_allowed',
            message: 'Blocking findings must be resolved, not acknowledged.',
          },
        ],
        'This finding has to be resolved.',
      );
    }
    if (
      (decision.action === 'confirm_interpretation' || decision.action === 'choose_value') &&
      !decision.value
    ) {
      throw AppError.validation([
        { path: 'value', code: 'required', message: 'State the value you confirm.' },
      ]);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.validationIssue.update({
        where: { id: issueId },
        data: {
          status: decision.action === 'acknowledge' ? 'acknowledged' : 'resolved',
          decision: { ...decision },
          decidedBy: user.id,
          decidedAt: new Date(),
        },
      });
      await this.audit.record(
        {
          organizationId: user.organizationId,
          projectId: version.projectId,
          actorId: user.id,
          action: 'issue.decided',
          targetType: 'validation_issue',
          targetId: issueId,
          details: { ruleId: issue.ruleId, action: decision.action },
          requestId,
        },
        tx,
      );
      return row;
    });
    return toIssueDto(updated);
  }
}
