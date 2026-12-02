import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import { ApiError } from '@/shared/api/api-error';
import { followJob } from '@/shared/api/job-events';
import { uploadWorkbook } from '@/shared/api/upload';
import { API_BASE } from '@/shared/api/use-api';
import { projectKeys } from '../opportunities/api';
import { type UploadFailure, checkFileLocally, useUploadStore } from './upload-store';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function toFailure(error: unknown): UploadFailure {
  if (error instanceof ApiError) {
    const existing = error.problem?.context?.existingFileVersionId;
    return {
      code: error.code,
      message: error.message,
      errorId: error.problem?.errorId,
      existingFileVersionId: typeof existing === 'string' ? existing : undefined,
    };
  }
  return { code: 'UNEXPECTED', message: 'The upload stopped unexpectedly. Try again.' };
}

/**
 * Upload → follow the ingest job → refresh the file list. Each step is written to the upload
 * store so the Sources screen can narrate it (UI_UX_GUIDELINES §4.5).
 */
export function useUploader(projectId: string) {
  const { getAccessToken } = useAuth();
  const queryClient = useQueryClient();
  const add = useUploadStore((s) => s.add);
  const update = useUploadStore((s) => s.update);

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: projectKeys.files(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.all, exact: true });
  }, [queryClient, projectId]);

  const run = useCallback(
    async (id: string, file: File, controller: AbortController, allowDuplicate = false) => {
      const local = checkFileLocally(file);
      if (local) {
        update(id, { phase: 'failed', failure: local });
        return;
      }
      try {
        const token = await getAccessToken();
        const response = await uploadWorkbook({
          baseUrl: API_BASE,
          token,
          projectId,
          file,
          allowDuplicate,
          signal: controller.signal,
          onProgress: ({ loaded, total }) => update(id, { loaded, total }),
        });
        update(id, (entry) => ({
          phase: 'processing',
          loaded: entry.total,
          fileVersionId: response.fileVersion.id,
          steps: [{ stage: 'stored', message: 'Stored unchanged' }],
        }));
        refresh();

        const last = await followJob({
          baseUrl: API_BASE,
          getAccessToken,
          jobId: response.job.id,
          signal: controller.signal,
          onEvent: (event) =>
            update(id, (entry) => ({
              progress: event.progress,
              steps:
                event.status === 'running' && event.message
                  ? [
                      ...entry.steps.filter((s) => s.stage !== event.stage),
                      { stage: event.stage, message: event.message },
                    ]
                  : entry.steps,
            })),
        });

        if (last?.status === 'succeeded') {
          const counts = last.payload?.issueCounts as { needsYou?: number } | undefined;
          update(id, {
            phase: 'ready',
            progress: 100,
            summary:
              counts?.needsYou && counts.needsYou > 0
                ? `Ready · ${plural(counts.needsYou, 'finding')} need you`
                : 'Ready · nothing needs you',
          });
        } else if (last) {
          const payload = last.payload ?? {};
          update(id, {
            phase: 'failed',
            failure: {
              code: typeof payload.code === 'string' ? payload.code : 'PROCESSING_FAILED',
              message: last.message ?? 'Processing failed.',
              errorId: typeof payload.errorId === 'string' ? payload.errorId : undefined,
            },
          });
        }
      } catch (error) {
        if (controller.signal.aborted) update(id, { phase: 'cancelled' });
        else update(id, { phase: 'failed', failure: toFailure(error) });
      } finally {
        refresh();
      }
    },
    [getAccessToken, projectId, refresh, update],
  );

  const start = useCallback(
    (files: File[]) => {
      for (const file of files) {
        const id = crypto.randomUUID();
        const controller = new AbortController();
        add({
          id,
          projectId,
          file,
          phase: 'uploading',
          loaded: 0,
          total: file.size,
          startedAt: Date.now(),
          steps: [],
          progress: 0,
          controller,
        });
        void run(id, file, controller);
      }
    },
    [add, projectId, run],
  );

  /** Retry, optionally accepting that the same file already exists. */
  const retry = useCallback(
    (id: string, file: File, allowDuplicate = false) => {
      const controller = new AbortController();
      update(id, {
        phase: 'uploading',
        loaded: 0,
        startedAt: Date.now(),
        steps: [],
        progress: 0,
        failure: undefined,
        controller,
      });
      void run(id, file, controller, allowDuplicate);
    },
    [run, update],
  );

  return { start, retry };
}
