import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type CreateProjectRequest,
  type Project,
  createProjectRequestSchema,
  idSchema,
} from '@wh/contracts';
import { type FastifyRequest } from 'fastify';
import { CurrentPrincipal } from '../../auth/decorators';
import { type Principal } from '../../auth/principal';
import { Idempotent } from '../../common/idempotency/idempotency.interceptor';
import { ZodValidationPipe } from '../../common/validation/zod-validation.pipe';
import { UsersService } from '../../users/users.service';
import { ProjectsService } from './projects.service';

export const projectIdPipe = new ZodValidationPipe(idSchema('prj'));

@ApiTags('Opportunities')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly users: UsersService,
  ) {}

  @Post()
  @HttpCode(201)
  @Idempotent()
  async create(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodValidationPipe(createProjectRequestSchema)) body: CreateProjectRequest,
    @Req() request: FastifyRequest,
  ): Promise<Project> {
    const user = await this.users.resolve(principal);
    return this.projects.create(user, body, request.id);
  }

  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
  ): Promise<{ items: Project[]; nextCursor: null }> {
    const user = await this.users.resolve(principal);
    return { items: await this.projects.list(user), nextCursor: null };
  }

  @Get(':projectId')
  async get(
    @CurrentPrincipal() principal: Principal,
    @Param('projectId', projectIdPipe) projectId: string,
  ): Promise<Project> {
    const user = await this.users.resolve(principal);
    return this.projects.get(user, projectId);
  }
}
