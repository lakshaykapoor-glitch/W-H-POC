import {
  type Issue,
  type IssueDecisionRequest,
  type IssuesResponse,
  cellsResponseSchema,
  fileVersionSchema,
  issueSchema,
  issuesResponseSchema,
  regionSchema,
  worksheetSchema,
} from '@wh/contracts';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { useApiClient } from '@/shared/api/use-api';
import { projectKeys } from '../opportunities/api';
import { type Rect, toRange } from './a1';

/** The API returns at most this many cells per request (API_DOCUMENTATION §6.5). */
export const MAX_CELLS_PER_REQUEST = 5_000;

export const workbookKeys = {
  version: (id: string) => ['file-versions', id] as const,
  sheets: (id: string) => ['file-versions', id, 'sheets'] as const,
  regions: (id: string) => ['file-versions', id, 'regions'] as const,
  issues: (id: string) => ['file-versions', id, 'issues'] as const,
  cells: (id: string, sheetId: string) => ['file-versions', id, 'cells', sheetId] as const,
};

export function useFileVersion(id: string | undefined) {
  const api = useApiClient();
  return useQuery({
    queryKey: workbookKeys.version(id ?? ''),
    queryFn: ({ signal }) =>
      api.request(`/file-versions/${id}`, { schema: fileVersionSchema, signal }),
    enabled: Boolean(id),
  });
}

export function useSheets(id: string | undefined, enabled: boolean) {
  const api = useApiClient();
  return useQuery({
    queryKey: workbookKeys.sheets(id ?? ''),
    queryFn: ({ signal }) =>
      api.request(`/file-versions/${id}/sheets`, { schema: z.array(worksheetSchema), signal }),
    enabled: Boolean(id) && enabled,
    staleTime: Infinity, // an extracted version never changes
  });
}

export function useRegions(id: string | undefined, enabled: boolean) {
  const api = useApiClient();
  return useQuery({
    queryKey: workbookKeys.regions(id ?? ''),
    queryFn: ({ signal }) =>
      api.request(`/file-versions/${id}/regions`, { schema: z.array(regionSchema), signal }),
    enabled: Boolean(id) && enabled,
  });
}

export function useIssues(id: string | undefined, enabled: boolean) {
  const api = useApiClient();
  return useQuery({
    queryKey: workbookKeys.issues(id ?? ''),
    queryFn: ({ signal }) =>
      api.request(`/file-versions/${id}/issues`, { schema: issuesResponseSchema, signal }),
    enabled: Boolean(id) && enabled,
  });
}

/**
 * Cells of a sheet, fetched in row bands that stay under the per-request cell limit. The next
 * band loads when the user scrolls near the end of the loaded rows.
 */
export function useSheetCells(id: string, sheetId: string | undefined, used: Rect | null) {
  const api = useApiClient();
  const width = used ? used.right - used.left + 1 : 1;
  const rowsPerPage = Math.max(1, Math.floor(MAX_CELLS_PER_REQUEST / width));
  return useInfiniteQuery({
    queryKey: workbookKeys.cells(id, sheetId ?? ''),
    enabled: Boolean(sheetId && used),
    initialPageParam: used?.top ?? 1,
    queryFn: ({ pageParam, signal }) => {
      const band: Rect = {
        top: pageParam,
        bottom: Math.min(used!.bottom, pageParam + rowsPerPage - 1),
        left: used!.left,
        right: Math.min(used!.right, used!.left + MAX_CELLS_PER_REQUEST - 1),
      };
      return api.request(`/file-versions/${id}/sheets/${sheetId}/cells?range=${toRange(band)}`, {
        schema: cellsResponseSchema,
        signal,
      });
    },
    getNextPageParam: (_last, pages) => {
      const next = (used?.top ?? 1) + pages.length * rowsPerPage;
      return used && next <= used.bottom ? next : undefined;
    },
    staleTime: Infinity,
  });
}

export function useDecideIssue(fileVersionId: string, projectId: string) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ issueId, decision }: { issueId: string; decision: IssueDecisionRequest }) =>
      api.request(`/issues/${issueId}/decision`, {
        method: 'POST',
        body: decision,
        schema: issueSchema,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: (updated: Issue) => {
      queryClient.setQueryData<IssuesResponse>(workbookKeys.issues(fileVersionId), (current) =>
        current
          ? { ...current, items: current.items.map((i) => (i.id === updated.id ? updated : i)) }
          : current,
      );
      // Counts on the file and in the pipeline bar come from the server.
      void queryClient.invalidateQueries({ queryKey: workbookKeys.issues(fileVersionId) });
      void queryClient.invalidateQueries({ queryKey: workbookKeys.version(fileVersionId) });
      void queryClient.invalidateQueries({ queryKey: projectKeys.files(projectId) });
    },
  });
}

export function useSetRegionSelected(fileVersionId: string) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ regionId, selected }: { regionId: string; selected: boolean }) =>
      api.request(`/regions/${regionId}`, {
        method: 'PATCH',
        body: { selected },
        schema: regionSchema,
      }),
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: workbookKeys.regions(fileVersionId) }),
  });
}
