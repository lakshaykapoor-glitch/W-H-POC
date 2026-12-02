import { Injectable } from '@nestjs/common';
import {
  type CreateProjectRequest,
  type Project,
  type ProjectRole,
  createProjectRequestSchema,
} from '@wh/contracts';
import { type AppUser, newId } from '@wh/db';
import { ProjectAccessService } from '../../common/access/project-access.service';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../database/prisma.service';

type ProjectRow = {
  id: string;
  name: string;
  customerLabel: string | null;
  description: string | null;
  defaultLocale: string;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
  _count: { sourceFiles: number };
};

const PROJECT_SELECT = {
  id: true,
  name: true,
  customerLabel: true,
  description: true,
  defaultLocale: true,
  revision: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { sourceFiles: { where: { deletedAt: null } } } },
} as const;

function toDto(row: ProjectRow, myRole: ProjectRole): Project {
  return {
    id: row.id,
    name: row.name,
    customerLabel: row.customerLabel,
    description: row.description,
    defaultLocale: row.defaultLocale,
    myRole,
    revision: row.revision,
    counts: { files: row._count.sourceFiles },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Opportunities ("projects"): the workspace for one customer deal (API_DOCUMENTATION §6.2). */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccessService,
    private readonly audit: AuditService,
  ) {}

  async create(user: AppUser, input: CreateProjectRequest, requestId: string): Promise<Project> {
    const data = createProjectRequestSchema.parse(input);
    const id = newId('project');
    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          id,
          organizationId: user.organizationId,
          name: data.name,
          customerLabel: data.customerLabel ?? null,
          description: data.description ?? null,
          defaultLocale: data.defaultLocale,
          createdBy: user.id,
          members: { create: { userId: user.id, role: 'owner', addedBy: user.id } },
        },
        select: PROJECT_SELECT,
      });
      await this.audit.record(
        {
          organizationId: user.organizationId,
          projectId: id,
          actorId: user.id,
          action: 'project.created',
          targetType: 'project',
          targetId: id,
          requestId,
        },
        tx,
      );
      return created;
    });
    return toDto(row, 'owner');
  }

  /** The caller's opportunities, most recently active first. */
  async list(user: AppUser): Promise<Project[]> {
    const memberships = await this.prisma.projectMember.findMany({
      where: { userId: user.id, project: { deletedAt: null } },
      select: { role: true, project: { select: PROJECT_SELECT } },
      orderBy: { project: { updatedAt: 'desc' } },
      take: 100,
    });
    return memberships.map((m) => toDto(m.project, m.role as ProjectRole));
  }

  async get(user: AppUser, projectId: string): Promise<Project> {
    const role = await this.access.require(user.id, projectId, 'viewer');
    const row = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: PROJECT_SELECT,
    });
    return toDto(row, role);
  }
}
