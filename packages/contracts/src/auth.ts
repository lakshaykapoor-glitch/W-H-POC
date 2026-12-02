import { z } from 'zod';

export const PLATFORM_ROLES = ['SalesRep', 'Reviewer', 'TemplateAdmin', 'SystemAdmin'] as const;
export const platformRoleSchema = z.enum(PLATFORM_ROLES);
export type PlatformRole = z.infer<typeof platformRoleSchema>;

/** `GET /auth/config`: values the SPA needs to start sign-in (API_DOCUMENTATION §6.1). */
export const authConfigSchema = z.object({
  mode: z.enum(['entra', 'dev']),
  tenantId: z.string().nullable(),
  clientId: z.string().nullable(),
  apiScope: z.string().nullable(),
  authority: z.string().nullable(),
});
export type AuthConfig = z.infer<typeof authConfigSchema>;

/** `GET /me`: the signed-in user and what they may do. */
export const meSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string(),
  platformRoles: z.array(platformRoleSchema),
  preferences: z.object({ locale: z.string() }),
  capabilities: z.object({
    canCreateProject: z.boolean(),
    canManageTemplates: z.boolean(),
    canAdminister: z.boolean(),
  }),
});
export type Me = z.infer<typeof meSchema>;
