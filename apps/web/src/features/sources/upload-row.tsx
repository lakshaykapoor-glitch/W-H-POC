import { Check, CircleAlert, FileSpreadsheet, LoaderCircle, X } from 'lucide-react';
import { Link } from 'react-router';
import { fileSize } from '@/shared/format/time';
import { Button } from '@/shared/ui/button';
import { ProgressBar } from '@/shared/ui/feedback';
import { FAILURE_FIX, type UploadEntry } from './upload-store';

/** The processing narrative, in order (UI_UX_GUIDELINES §4.5). */
const STAGES: { stage: string; pending: string }[] = [
  { stage: 'stored', pending: 'Store the original' },
  { stage: 'scan', pending: 'Security check' },
  { stage: 'extract', pending: 'Read sheets and tables' },
  { stage: 'validate', pending: 'Check values' },
];

function timeLeft(entry: UploadEntry): string | null {
  const elapsed = (Date.now() - entry.startedAt) / 1000;
  if (entry.loaded === 0 || elapsed < 1) return null;
  const seconds = Math.ceil((entry.total - entry.loaded) / (entry.loaded / elapsed));
  return seconds < 60 ? `${seconds} s left` : `${Math.ceil(seconds / 60)} min left`;
}

function Narrative({ entry }: { entry: UploadEntry }) {
  const reached = new Map(entry.steps.map((s) => [s.stage, s.message]));
  const currentIndex = Math.max(...STAGES.map((s, i) => (reached.has(s.stage) ? i : -1)));
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
      {STAGES.map((s, i) => {
        const done = i < currentIndex || (i === currentIndex && entry.phase === 'ready');
        const active = i === currentIndex && entry.phase === 'processing';
        return (
          <li
            key={s.stage}
            className={`flex items-center gap-2 ${i > currentIndex ? 'text-ink-3' : 'text-ink'}`}
          >
            {done ? (
              <Check size={13} className="text-trace" aria-label="Done" />
            ) : active ? (
              <LoaderCircle
                size={13}
                className="animate-spin text-accent"
                aria-label="In progress"
              />
            ) : (
              <span
                className="inline-block size-[13px] rounded-full border border-rule"
                aria-hidden="true"
              />
            )}
            <span className={active ? 'font-semibold' : ''}>
              {reached.get(s.stage) ?? s.pending}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One upload of this session: bytes → narrative → ready or a failure with its fix. */
export function UploadRow({
  entry,
  onRetry,
  onDismiss,
}: {
  entry: UploadEntry;
  onRetry: (allowDuplicate?: boolean) => void;
  onDismiss: () => void;
}) {
  const percent = entry.total > 0 ? Math.round((entry.loaded / entry.total) * 100) : 0;
  const fix = entry.failure ? FAILURE_FIX[entry.failure.code] : undefined;

  return (
    <li
      className={`flex flex-col gap-3 border-t border-rule px-4 py-3.5 first:border-t-0 ${
        entry.phase === 'failed' ? 'bg-critical-wash/60' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <FileSpreadsheet size={18} className="text-ink-2" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate font-semibold">{entry.file.name}</span>
        <span className="font-data text-xs text-ink-2">{fileSize(entry.file.size)}</span>
        {entry.phase === 'uploading' ? (
          <Button size="sm" variant="ghost" onClick={() => entry.controller.abort()}>
            Cancel
          </Button>
        ) : entry.phase !== 'processing' ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Dismiss ${entry.file.name}`}
            className="rounded-md p-1 text-ink-3 hover:bg-canvas"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {entry.phase === 'uploading' ? (
        <div className="flex flex-col gap-1.5">
          <ProgressBar value={percent} label={`Uploading ${entry.file.name}`} />
          <span className="font-data text-xs text-ink-2">
            {fileSize(entry.loaded)} of {fileSize(entry.total)} · {percent} %
            {timeLeft(entry) ? ` · ${timeLeft(entry)}` : ''}
          </span>
        </div>
      ) : null}

      {entry.phase === 'processing' || entry.phase === 'ready' ? (
        <div className="flex flex-col gap-2">
          {entry.phase === 'processing' ? (
            <ProgressBar value={entry.progress || null} label={`Processing ${entry.file.name}`} />
          ) : null}
          <Narrative entry={entry} />
        </div>
      ) : null}

      {entry.phase === 'ready' && entry.fileVersionId ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-trace">{entry.summary}</span>
          <Link
            to={`../data?file=${entry.fileVersionId}`}
            relative="path"
            className="ml-auto inline-flex h-7 items-center rounded-[var(--radius-control)] bg-accent px-2.5 text-xs font-semibold text-on-accent no-underline"
          >
            Review data
          </Link>
        </div>
      ) : null}

      {entry.phase === 'cancelled' ? (
        <div className="flex items-center gap-3 text-ink-2">
          Upload cancelled. Nothing was stored.
          <Button size="sm" onClick={() => onRetry()}>
            Upload again
          </Button>
        </div>
      ) : null}

      {entry.phase === 'failed' && entry.failure ? (
        <div className="flex flex-col gap-2" role="alert">
          <span className="flex items-start gap-2 text-critical">
            <CircleAlert size={15} className="mt-px shrink-0" aria-hidden="true" />
            <span>{entry.failure.message}</span>
          </span>
          {fix ? <span className="text-ink-2">{fix}</span> : null}
          <div className="flex flex-wrap items-center gap-2">
            {entry.failure.existingFileVersionId ? (
              <>
                <Link
                  to={`../data?file=${entry.failure.existingFileVersionId}`}
                  relative="path"
                  className="inline-flex h-7 items-center rounded-[var(--radius-control)] border border-rule bg-surface px-2.5 text-xs font-medium text-ink no-underline"
                >
                  Open the existing copy
                </Link>
                <Button size="sm" variant="ghost" onClick={() => onRetry(true)}>
                  Upload anyway
                </Button>
              </>
            ) : entry.failure.code !== 'UNSUPPORTED_FILE_TYPE' &&
              entry.failure.code !== 'FILE_TOO_LARGE' ? (
              <Button size="sm" onClick={() => onRetry()}>
                Upload again
              </Button>
            ) : null}
            {entry.failure.errorId ? (
              <details className="ml-auto text-xs text-ink-2">
                <summary className="cursor-pointer">Details</summary>
                Error ID <span className="font-data">{entry.failure.errorId}</span>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}
    </li>
  );
}
