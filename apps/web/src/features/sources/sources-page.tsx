import { type FileVersion } from '@wh/contracts';
import { CircleAlert, FileSpreadsheet, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { absoluteTime, fileSize, relativeTime } from '@/shared/format/time';
import { ErrorPanel, Skeleton } from '@/shared/ui/feedback';
import { useSourceFiles } from '../opportunities/api';
import { useOpportunity } from '../opportunities/opportunity-context';
import { DropZone } from './drop-zone';
import { UploadRow } from './upload-row';
import { useUploadStore } from './upload-store';
import { useUploader } from './use-uploader';

const REASSURANCE = [
  'The original file is stored unchanged. Everything you see is read from it, never typed in.',
  'Macros and links to other files are never run or followed.',
  'Numbers are kept exactly as stored, with no rounding.',
  'Missing values stay missing (n/a). They are never turned into 0.',
  'Rows that look confidential are excluded from slides and from the AI.',
];

function VersionStatus({ version }: { version: FileVersion }) {
  switch (version.status) {
    case 'extracted': {
      const open = version.issueCounts.open;
      return open > 0 ? (
        <span className="font-semibold text-attention">{open} findings need you</span>
      ) : (
        <span className="font-semibold text-trace">Ready · nothing needs you</span>
      );
    }
    case 'uploaded':
    case 'scanned':
      return (
        <span className="flex items-center gap-1.5 text-accent">
          <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> Processing
        </span>
      );
    default:
      return (
        <span className="flex items-start gap-1.5 text-critical">
          <CircleAlert size={14} className="mt-px shrink-0" aria-hidden="true" />
          {version.statusReason ?? 'This file could not be read.'}
        </span>
      );
  }
}

/** Screen 5 · Sources: upload and processing (UI_UX_GUIDELINES §4.5). */
export function SourcesPage() {
  const { project } = useOpportunity();
  const files = useSourceFiles(project.id);
  const { start, retry } = useUploader(project.id);
  const allEntries = useUploadStore((s) => s.entries);
  const entries = allEntries.filter((e) => e.projectId === project.id);
  const remove = useUploadStore((s) => s.remove);

  // Versions this session is already narrating are not listed twice.
  const narrated = new Set(entries.map((e) => e.fileVersionId).filter(Boolean));
  const stored = (files.data ?? []).filter((f) => f.versions[0] && !narrated.has(f.versions[0].id));
  const empty = files.isSuccess && files.data.length === 0 && entries.length === 0;
  const canEdit = project.myRole !== 'viewer';

  return (
    <div className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-6 px-6 pb-12 pt-6">
      <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-4">
        {canEdit ? <DropZone large={empty} onFiles={start} /> : null}

        {entries.length > 0 ? (
          <section
            aria-label="Uploads in progress"
            className="rounded-[var(--radius-panel)] border border-rule bg-surface"
          >
            <ul className="m-0 list-none p-0">
              {entries.map((entry) => (
                <UploadRow
                  key={entry.id}
                  entry={entry}
                  onRetry={(allowDuplicate) => retry(entry.id, entry.file, allowDuplicate)}
                  onDismiss={() => remove(entry.id)}
                />
              ))}
            </ul>
          </section>
        ) : null}

        {files.isError ? (
          <ErrorPanel error={files.error} title="The file list couldn't be loaded" />
        ) : files.isLoading ? (
          <Skeleton className="h-16" />
        ) : stored.length > 0 ? (
          <section aria-labelledby="files-heading" className="flex flex-col gap-2">
            <h2
              id="files-heading"
              className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2"
            >
              Workbooks
            </h2>
            <ul className="m-0 list-none rounded-[var(--radius-panel)] border border-rule bg-surface p-0">
              {stored.map((file) => {
                const version = file.versions[0]!;
                return (
                  <li
                    key={file.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-rule px-4 py-3 first:border-t-0"
                  >
                    <FileSpreadsheet size={18} className="text-ink-2" aria-hidden="true" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{file.displayName}</span>
                      <span className="text-xs text-ink-2">
                        <span className="font-data">v{version.versionNo}</span> ·{' '}
                        {fileSize(version.sizeBytes)} · {version.uploadedBy.displayName} ·{' '}
                        <span title={absoluteTime(version.createdAt)}>
                          {relativeTime(version.createdAt)}
                        </span>
                      </span>
                    </div>
                    <div className="text-xs">
                      <VersionStatus version={version} />
                    </div>
                    {version.status === 'extracted' ? (
                      <Link
                        to={`../data?file=${version.id}`}
                        relative="path"
                        className="inline-flex h-7 items-center rounded-[var(--radius-control)] border border-rule px-2.5 text-xs font-medium text-ink no-underline hover:border-accent"
                      >
                        Review data
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : !canEdit && files.isSuccess ? (
          <p className="m-0 text-ink-2">No workbooks have been added to this opportunity yet.</p>
        ) : null}
      </div>

      <aside
        aria-labelledby="what-happens"
        className="flex min-w-0 flex-[1_1_280px] flex-col gap-3 rounded-[var(--radius-panel)] border border-rule bg-surface px-4 py-4"
      >
        <h2 id="what-happens" className="m-0 flex items-center gap-2 text-[13px] font-semibold">
          <ShieldCheck size={16} className="text-trace" aria-hidden="true" /> What happens to your
          file
        </h2>
        <ul className="m-0 flex list-disc flex-col gap-2 pl-4 text-ink-2">
          {REASSURANCE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
