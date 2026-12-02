import { type CreateProjectRequest, projectSchema, sourceFileSchema } from '@wh/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useApiClient } from '@/shared/api/use-api';

const projectListSchema = z.object({
  items: z.array(projectSchema),
  nextCursor: z.string().nullable(),
});

export const projectKeys = {
  all: ['projects'] as const,
  detail: (projectId: string) => ['projects', projectId] as const,
  files: (projectId: string) => ['projects', projectId, 'files'] as const,
};

export function useProjects() {
  const api = useApiClient();
  return useQuery({
    queryKey: projectKeys.all,
    queryFn: ({ signal }) => api.request('/projects', { schema: projectListSchema, signal }),
  });
}

export function useProject(projectId: string) {
  const api = useApiClient();
  return useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: ({ signal }) =>
      api.request(`/projects/${projectId}`, { schema: projectSchema, signal }),
  });
}

export function useCreateProject() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectRequest) =>
      api.request('/projects', {
        method: 'POST',
        body: input,
        schema: projectSchema,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.all, exact: true });
    },
  });
}

/** Source files with their versions. While a file is still processing, the list refreshes. */
export function useSourceFiles(projectId: string) {
  const api = useApiClient();
  return useQuery({
    queryKey: projectKeys.files(projectId),
    queryFn: ({ signal }) =>
      api.request(`/projects/${projectId}/files`, { schema: z.array(sourceFileSchema), signal }),
    refetchInterval: (query) =>
      query.state.data?.some((file) =>
        ['uploaded', 'scanned'].includes(file.versions[0]?.status ?? ''),
      )
        ? 2_000
        : false,
  });
}
