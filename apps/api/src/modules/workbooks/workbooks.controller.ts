import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type CellsResponse,
  type FileVersion,
  type Issue,
  type IssueDecisionRequest,
  type IssuesResponse,
  type Region,
  type Worksheet,
  cellsQuerySchema,
  idSchema,
  issueDecisionRequestSchema,
  issuesQuerySchema,
  updateRegionRequestSchema,
} from '@wh/contracts';
import { type FastifyRequest } from 'fastify';
import { type z } from 'zod';
import { CurrentPrincipal } from '../../auth/decorators';
import { type Principal } from '../../auth/principal';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { UsersService } from '../../users/users.service';
import { WorkbooksService } from './workbooks.service';

const fileVersionIdPipe = new ZodValidationPipe(idSchema('fv'));
const sheetIdPipe = new ZodValidationPipe(idSchema('sh'));
const regionIdPipe = new ZodValidationPipe(idSchema('reg'));
const issueIdPipe = new ZodValidationPipe(idSchema('iss'));

@ApiTags('Data Studio')
@ApiBearerAuth()
@Controller()
export class WorkbooksController {
  constructor(
    private readonly workbooks: WorkbooksService,
    private readonly users: UsersService,
  ) {}

  @Get('file-versions/:fileVersionId')
  async fileVersion(
    @CurrentPrincipal() principal: Principal,
    @Param('fileVersionId', fileVersionIdPipe) id: string,
  ): Promise<FileVersion> {
    return this.workbooks.getFileVersion(await this.users.resolve(principal), id);
  }

  @Get('file-versions/:fileVersionId/sheets')
  async sheets(
    @CurrentPrincipal() principal: Principal,
    @Param('fileVersionId', fileVersionIdPipe) id: string,
  ): Promise<Worksheet[]> {
    return this.workbooks.sheets(await this.users.resolve(principal), id);
  }

  @Get('file-versions/:fileVersionId/sheets/:sheetId/cells')
  async cells(
    @CurrentPrincipal() principal: Principal,
    @Param('fileVersionId', fileVersionIdPipe) id: string,
    @Param('sheetId', sheetIdPipe) sheetId: string,
    @Query(new ZodValidationPipe(cellsQuerySchema)) query: z.infer<typeof cellsQuerySchema>,
  ): Promise<CellsResponse> {
    return this.workbooks.cells(await this.users.resolve(principal), id, sheetId, query.range);
  }

  @Get('file-versions/:fileVersionId/regions')
  async regions(
    @CurrentPrincipal() principal: Principal,
    @Param('fileVersionId', fileVersionIdPipe) id: string,
  ): Promise<Region[]> {
    return this.workbooks.regions(await this.users.resolve(principal), id);
  }

  @Patch('regions/:regionId')
  async updateRegion(
    @CurrentPrincipal() principal: Principal,
    @Param('regionId', regionIdPipe) regionId: string,
    @Body(new ZodValidationPipe(updateRegionRequestSchema)) body: { selected: boolean },
    @Req() request: FastifyRequest,
  ): Promise<Region> {
    const user = await this.users.resolve(principal);
    return this.workbooks.setRegionSelected(user, regionId, body.selected, request.id);
  }

  @Get('file-versions/:fileVersionId/issues')
  async issues(
    @CurrentPrincipal() principal: Principal,
    @Param('fileVersionId', fileVersionIdPipe) id: string,
    @Query(new ZodValidationPipe(issuesQuerySchema)) query: z.infer<typeof issuesQuerySchema>,
  ): Promise<IssuesResponse> {
    return this.workbooks.issues(await this.users.resolve(principal), id, query);
  }

  @Post('issues/:issueId/decision')
  @HttpCode(200)
  async decide(
    @CurrentPrincipal() principal: Principal,
    @Param('issueId', issueIdPipe) issueId: string,
    @Body(new ZodValidationPipe(issueDecisionRequestSchema)) body: IssueDecisionRequest,
    @Req() request: FastifyRequest,
  ): Promise<Issue> {
    const user = await this.users.resolve(principal);
    return this.workbooks.decide(user, issueId, body, request.id);
  }
}
