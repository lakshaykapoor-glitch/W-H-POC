import { z } from 'zod';

export const PROJECT_ROLES = ['owner', 'editor', 'viewer'] as const;
export const projectRoleSchema = z.enum(PROJECT_ROLES);
export type ProjectRole = z.infer<typeof projectRoleSchema>;

/** `POST /projects` (API_DOCUMENTATION §6.2). Unknown fields are rejected. */
export const createProjectRequestSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(200),
    customerLabel: z.string().trim().max(200).nullish(),
    description: z.string().trim().max(2000).nullish(),
    defaultLocale: z
      .string()
      .regex(/^[a-z]{2}-[A-Z]{2}$/, 'Use a locale like en-GB')
      .default('en-GB'),
  })
  .strict();
export type CreateProjectRequest = z.input<typeof createProjectRequestSchema>;

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  customerLabel: z.string().nullable(),
  description: z.string().nullable(),
  defaultLocale: z.string(),
  myRole: projectRoleSchema,
  revision: z.number().int(),
  counts: z.object({ files: z.number().int() }),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof projectSchema>;
