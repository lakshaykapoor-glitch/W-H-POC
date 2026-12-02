import { Injectable } from '@nestjs/common';
import { type AppUser, newId } from '@wh/db';
import { type Me, type PlatformRole } from '@wh/contracts';
import { type Principal } from '../auth/principal';
import { AppError } from '../common/errors/app-error';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The caller's user record for any authenticated request. A cheap lookup by the token's
   * object ID; falls back to a full sync on first contact. Disabled users are refused.
   */
  async resolve(principal: Principal): Promise<AppUser> {
    const user = await this.prisma.appUser.findUnique({
      where: { entraObjectId: principal.objectId },
    });
    if (!user) return this.syncFromPrincipal(principal);
    if (user.status !== 'active') throw AppError.forbidden('Your account is disabled.');
    return user;
  }

  /**
   * Creates or refreshes the user record from the verified token on each `/me` call.
   * The organisation must already exist (provisioned for the W&H tenant), so tokens from
   * other tenants can't create accounts.
   */
  async syncFromPrincipal(principal: Principal): Promise<AppUser> {
    const organization = await this.prisma.organization.findUnique({
      where: { entraTenantId: principal.tenantId },
    });
    if (!organization) {
      throw AppError.forbidden('Your organisation is not set up for Sales Insight Studio.');
    }
    const user = await this.prisma.appUser.upsert({
      where: { entraObjectId: principal.objectId },
      update: {
        email: principal.email,
        displayName: principal.displayName,
        platformRoles: principal.roles,
        lastSignInAt: new Date(),
      },
      create: {
        id: newId('user'),
        organizationId: organization.id,
        entraObjectId: principal.objectId,
        email: principal.email,
        displayName: principal.displayName,
        platformRoles: principal.roles,
        preferences: { locale: 'en-GB' },
        lastSignInAt: new Date(),
      },
    });
    if (user.status !== 'active') throw AppError.forbidden('Your account is disabled.');
    return user;
  }

  toMe(user: AppUser): Me {
    const roles = user.platformRoles as PlatformRole[];
    const prefs = (user.preferences ?? {}) as { locale?: string };
    return {
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      platformRoles: roles,
      preferences: { locale: prefs.locale ?? 'en-GB' },
      capabilities: {
        canCreateProject: roles.includes('SalesRep') || roles.includes('Reviewer'),
        canManageTemplates: roles.includes('TemplateAdmin'),
        canAdminister: roles.includes('SystemAdmin'),
      },
    };
  }
}
