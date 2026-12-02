import { Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { type SourceFile, type UploadResponse, idSchema } from '@wh/contracts';
import { type FastifyReply, type FastifyRequest } from 'fastify';
import { CurrentPrincipal } from '../../auth/decorators';
import { type Principal } from '../../auth/principal';
import { AppError } from '../../common/errors/app-error';
import { Idempotent } from '../../common/idempotency/idempotency.interceptor';
import { UsersService } from '../../users/users.service';
import { projectIdPipe } from '../projects/projects.controller';
import { FilesService } from './files.service';
import { readUpload } from './upload-reader';

const sourceFileIdSchema = idSchema('sfl');

@ApiTags('Files')
@ApiBearerAuth()
@Controller('projects/:projectId/files')
export class FilesController {
  constructor(
    private readonly files: FilesService,
    private readonly users: UsersService,
  ) {}

  /**
   * multipart/form-data: `file` (required), `sourceFileId` (new version of an existing file),
   * `allowDuplicate` ("true" to upload an identical file again). Fields must precede the file.
   */
  @Post()
  @HttpCode(202)
  @Idempotent()
  @ApiConsumes('multipart/form-data')
  async upload(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId', projectIdPipe) projectId: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UploadResponse> {
    if (!request.isMultipart()) {
      throw new AppError(
        'MALFORMED_REQUEST',
        400,
        'Expected a file upload',
        'Send multipart/form-data.',
      );
    }
    const user = await this.users.resolve(principal);
    const part = await request.file();
    if (!part)
      throw AppError.validation([{ path: 'file', code: 'required', message: 'Attach a file.' }]);

    const field = (name: string) => {
      const value = part.fields[name];
      return value && !Array.isArray(value) && 'value' in value ? String(value.value) : undefined;
    };
    const sourceFileId = field('sourceFileId');
    if (sourceFileId && !sourceFileIdSchema.safeParse(sourceFileId).success) {
      throw AppError.validation([
        { path: 'sourceFileId', code: 'invalid', message: 'Unknown file ID format.' },
      ]);
    }

    const file = await readUpload(part.file, part.filename);
    const result = await this.files.upload(user, projectId, file, {
      sourceFileId,
      allowDuplicate: field('allowDuplicate') === 'true',
      requestId: request.id,
    });
    void reply.header('location', `/api/v1/jobs/${result.job.id}`);
    return result;
  }

  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId', projectIdPipe) projectId: string,
  ): Promise<SourceFile[]> {
    return this.files.list(await this.users.resolve(principal), projectId);
  }
}
