import { Injectable } from '@nestjs/common';
import { type ProjectRole } from '@wh/contracts';
import { PrismaService } from '../../database/prisma.service';
import { AppError } from '../errors/app-error';

const RANK: Record<ProjectRole, number> = { viewer: 1, editor: 2, owner: 3 };

/**
 * Project-level authorisation (ARCHITECTURE §18.2). Every project-scoped lookup goes through
 * here. Non-members get 404, not 403, so other projects can't be discovered by probing IDs.
 */
@Injectable()
export class ProjectAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async require(userId: string, projectId: string, minimum: ProjectRole): Promise<ProjectRole> {
    const membership = await this.prisma.projectMember.findFirst({
      where: { projectId, userId, project: { deletedAt: null } },
      select: { role: true },
    });
    if (!membership) throw AppError.notFound('opportunity');
    const role = membership.role as ProjectRole;
    if (RANK[role] < RANK[minimum]) {
      throw AppError.forbidden(`This needs ${minimum} access to the opportunity.`);
    }
    return role;
  }
}
