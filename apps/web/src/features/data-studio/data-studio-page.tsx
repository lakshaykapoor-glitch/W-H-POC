import { type CellsResponse, type Issue, type RawCell, type Worksheet } from '@wh/contracts';
import { type InfiniteData, useQueryClient } from '@tanstack/react-query';
import { EyeOff, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorPanel, Skeleton } from '@/shared/ui/feedback';
import { useSourceFiles } from '../opportunities/api';
import { useOpportunity } from '../opportunities/opportunity-context';
import { currentVersions } from '../opportunities/pipeline';
import {
  useDecideIssue,
  useFileVersion,
  useIssues,
  useRegions,
  useSetRegionSelected,
  useSheets,
  workbookKeys,
} from './api';
import {
  type FindingFilter,
  decisionOptions,
  matchesFilter,
  needsYou,
  orderFindings,
} from './findings';
import {
  CellFacts,
  FindingInspector,
  FindingsList,
  LockedRowNote,
  RegionsSection,
} from './inspector';
import { SheetGrid } from './sheet-grid';

const FILTERS: { key: FindingFilter; label: string }[] = [
  { key: 'needs_you', label: 'Needs you' },
  { key: 'info', label: 'Information' },
  { key: 'decided', label: 'Decided' },
  { key: 'all', label: 'All' },
];

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Screen 6 · Data Studio (UI_UX_GUIDELINES §4.6). Selection lives in the URL. */
export function DataStudioPage() {
  const { project } = useOpportunity();
  const canEdit = project.myRole !== 'viewer';
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();

  const files = useSourceFiles(project.id);
  const versions = useMemo(() => currentVersions(files.data ?? []), [files.data]);
  const fileId =
    params.get('file') ?? versions.find((v) => v.status === 'extracted')?.id ?? versions[0]?.id;

  const version = useFileVersion(fileId);
  const extracted = version.data?.status === 'extracted';
  const sheets = useSheets(fileId, extracted);
  const issues = useIssues(fileId, extracted);
  const regions = useRegions(fileId, extracted);
  const decide = useDecideIssue(fileId ?? '', project.id);
  const toggleRegion = useSetRegionSelected(fileId ?? '');

  const filter = (params.get('show') as FindingFilter | null) ?? 'needs_you';
  const sheetOrder = useMemo(() => (sheets.data ?? []).map((s) => s.name), [sheets.data]);
  const allIssues = useMemo(
    () => orderFindings(issues.data?.items ?? [], sheetOrder),
    [issues.data, sheetOrder],
  );
  const visibleIssues = useMemo(
    () => allIssues.filter((i) => matchesFilter(i, filter)),
    [allIssues, filter],
  );
  const selectedIssue = allIssues.find((i) => i.id === params.get('finding')) ?? null;

  const sheet: Worksheet | undefined = useMemo(() => {
    const list = sheets.data ?? [];
    const byParam = list.find((s) => s.id === params.get('sheet'));
    if (byParam) return byParam;
    if (selectedIssue) return list.find((s) => s.name === selectedIssue.location.sheet);
    const withWork = list.find((s) =>
      allIssues.some((i) => needsYou(i) && i.location.sheet === s.name),
    );
    return withWork ?? list.find((s) => s.visibility === 'visible') ?? list[0];
  }, [sheets.data, params, selectedIssue, allIssues]);
  const selectedCell = params.get('cell');

  const update = useCallback(
    (patch: Record<string, string | null>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  const sheetIdByName = useCallback(
    (name: string) => sheets.data?.find((s) => s.name === name)?.id ?? null,
    [sheets.data],
  );

  const selectIssue = useCallback(
    (issue: Issue) =>
      update({ finding: issue.id, sheet: sheetIdByName(issue.location.sheet), cell: null }),
    [update, sheetIdByName],
  );
  const goto = useCallback(
    (sheetName: string, ref: string) =>
      update({ sheet: sheetIdByName(sheetName), cell: ref, finding: null }),
    [update, sheetIdByName],
  );

  /** Reads a cell the grid has already loaded (the inspector never fetches on its own). */
  const cachedCell = (sheetName: string, ref: string | undefined): RawCell | undefined => {
    const sheetId = sheetIdByName(sheetName);
    if (!fileId || !sheetId || !ref) return undefined;
    const data = queryClient.getQueryData<InfiniteData<CellsResponse>>(
      workbookKeys.cells(fileId, sheetId),
    );
    return data?.pages.flatMap((p) => p.cells).find((c) => c.ref === ref);
  };

  // J / K: next and previous finding; A: acknowledge; Esc: clear (UI_UX_GUIDELINES §8).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        if (visibleIssues.length === 0) return;
        const index = selectedIssue
          ? visibleIssues.findIndex((i) => i.id === selectedIssue.id)
          : -1;
        const nextIndex =
          key === 'j'
            ? Math.min(visibleIssues.length - 1, index + 1)
            : Math.max(0, index === -1 ? 0 : index - 1);
        selectIssue(visibleIssues[nextIndex]!);
        event.preventDefault();
      } else if (key === 'a' && selectedIssue && canEdit && selectedIssue.status === 'open') {
        const acknowledge = decisionOptions(selectedIssue).find(
          (o) => o.request.action === 'acknowledge',
        );
        if (acknowledge)
          decide.mutate({ issueId: selectedIssue.id, decision: acknowledge.request });
      } else if (key === 'escape') {
        update({ finding: null, cell: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visibleIssues, selectedIssue, selectIssue, canEdit, decide, update]);

  // ----- States before the workbook is ready -----
  if (files.isLoading || (fileId && version.isLoading)) {
    return (
      <div className="flex flex-col gap-2 p-6">
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-[420px]" />
      </div>
    );
  }
  if (!fileId) {
    return (
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <EmptyState
          title="No workbook yet"
          action={
            <Link to="../sources" relative="path" className="font-semibold text-accent">
              Go to Sources
            </Link>
          }
        >
          Upload the comparison workbook first. Its sheets and findings appear here.
        </EmptyState>
      </div>
    );
  }
  if (version.isError) {
    return (
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <ErrorPanel error={version.error} title="This workbook couldn't be opened" />
      </div>
    );
  }
  if (!extracted) {
    const processing = version.data?.status === 'uploaded' || version.data?.status === 'scanned';
    return (
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <EmptyState
          title={processing ? 'Still reading the workbook' : 'This workbook could not be read'}
          action={
            <Link to="../sources" relative="path" className="font-semibold text-accent">
              {processing ? 'Follow progress in Sources' : 'Upload it again in Sources'}
            </Link>
          }
        >
          {processing ? (
            <span className="inline-flex items-center gap-2">
              <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> This usually
              takes a few seconds.
            </span>
          ) : (
            (version.data?.statusReason ?? undefined)
          )}
        </EmptyState>
      </div>
    );
  }

  const counts = version.data!.issueCounts;
  const filterCount = (key: FindingFilter) => allIssues.filter((i) => matchesFilter(i, key)).length;
  const sheetRegions = (regions.data ?? []).filter((r) => r.worksheetId === sheet?.id);
  const nextOpen = allIssues.filter((i) => needsYou(i) && i.id !== selectedIssue?.id);

  return (
    <div className="flex h-full min-h-[560px] flex-col">
      {/* Toolbar: file, filters, continue */}
      <div className="flex flex-wrap items-center gap-3 border-b border-rule bg-surface px-6 py-2.5">
        {versions.length > 1 ? (
          <select
            aria-label="Workbook"
            value={fileId}
            onChange={(e) => setParams({ file: e.target.value }, { replace: true })}
            className="max-w-[260px] rounded-[var(--radius-control)] border border-rule bg-surface px-2 py-1.5"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id} disabled={v.status !== 'extracted'}>
                {v.originalFilename} · v{v.versionNo}
              </option>
            ))}
          </select>
        ) : (
          <span className="font-semibold">{version.data!.originalFilename}</span>
        )}
        <div role="radiogroup" aria-label="Show findings" className="flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="radio"
              aria-checked={filter === f.key}
              onClick={() => update({ show: f.key === 'needs_you' ? null : f.key })}
              className={`rounded-full border px-2.5 py-0.5 text-xs ${
                filter === f.key
                  ? 'border-ink bg-ink text-surface'
                  : 'border-rule text-ink-2 hover:border-ink-3'
              }`}
            >
              {f.label} <span className="font-data">{filterCount(f.key)}</span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-ink-2">
          {counts.open > 0 ? (
            <span className="font-semibold text-attention">{counts.open} need you</span>
          ) : (
            <span className="font-semibold text-trace">Nothing needs you in this file</span>
          )}
        </span>
        <Button
          variant="primary"
          disabled
          title={
            counts.blocking > 0
              ? `Resolve ${counts.blocking} blocking findings first`
              : 'The data dictionary arrives in the next release'
          }
        >
          Continue to data dictionary
        </Button>
      </div>

      {/* Sheet tabs */}
      <div
        role="tablist"
        aria-label="Sheets"
        className="flex gap-0.5 overflow-x-auto border-b border-rule bg-surface-sunken px-4"
      >
        {(sheets.data ?? []).map((s) => {
          const open = allIssues.filter((i) => needsYou(i) && i.location.sheet === s.name).length;
          const active = s.id === sheet?.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => update({ sheet: s.id, cell: null, finding: null })}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-xs ${
                active
                  ? 'border-accent bg-surface font-semibold text-ink'
                  : 'border-transparent text-ink-2 hover:text-ink'
              } ${s.visibility !== 'visible' ? 'italic' : ''}`}
            >
              {s.visibility !== 'visible' ? (
                <EyeOff size={12} aria-label="Hidden in Excel" />
              ) : null}
              {s.name}
              {open > 0 ? (
                <span className="rounded-full bg-attention-wash px-1.5 font-data text-[10px] font-semibold text-attention">
                  {open}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1">
        <div role="tabpanel" className="flex min-w-0 flex-1 flex-col bg-surface">
          {sheets.isLoading || issues.isLoading ? (
            <div className="flex flex-col gap-1.5 p-4">
              {Array.from({ length: 10 }, (_, i) => (
                <Skeleton key={i} className="h-6" />
              ))}
            </div>
          ) : sheets.isError || issues.isError ? (
            <div className="p-6">
              <ErrorPanel
                error={sheets.error ?? issues.error}
                title="The workbook couldn't be loaded"
              />
            </div>
          ) : sheet ? (
            <SheetGrid
              fileVersionId={fileId}
              sheet={sheet}
              issues={allIssues}
              selectedCell={selectedCell}
              selectedIssue={selectedIssue}
              onSelectCell={(ref) => update({ cell: ref, finding: null })}
              onSelectIssue={selectIssue}
            />
          ) : null}
          <div className="border-t border-rule px-4 py-1.5">
            <LockedRowNote />
          </div>
        </div>

        <aside
          aria-label="Inspector"
          className="flex w-[360px] shrink-0 flex-col overflow-y-auto border-l border-rule bg-surface max-[1199px]:w-[320px]"
        >
          {selectedIssue ? (
            <FindingInspector
              issue={selectedIssue}
              cell={cachedCell(selectedIssue.location.sheet, selectedIssue.location.cell)}
              canEdit={canEdit}
              pending={decide.isPending}
              error={decide.isError ? decide.error : null}
              onDecide={(decision) => decide.mutate({ issueId: selectedIssue.id, decision })}
              onGoto={goto}
              onBack={() => update({ finding: null })}
              next={nextOpen}
              onSelect={selectIssue}
            />
          ) : selectedCell && sheet ? (
            <>
              <div className="flex flex-col gap-3 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => update({ cell: null })}
                  className="w-fit text-xs text-ink-2 hover:text-accent"
                >
                  ← All findings
                </button>
                <CellFacts
                  cell={cachedCell(sheet.name, selectedCell)}
                  refText={`${sheet.name}!${selectedCell}`}
                />
              </div>
              {(() => {
                const touching = allIssues.filter(
                  (i) =>
                    i.location.sheet === sheet.name &&
                    (i.location.cell === selectedCell ||
                      i.related.includes(`${sheet.name}!${selectedCell}`)),
                );
                return touching.length > 0 ? (
                  <div className="border-t border-rule">
                    <FindingsList
                      issues={touching}
                      sheetOrder={sheetOrder}
                      onSelect={selectIssue}
                      emptyText=""
                    />
                  </div>
                ) : null;
              })()}
            </>
          ) : (
            <>
              <div className="px-4 pb-1 pt-3.5">
                <h2 className="m-0 text-[13px] font-semibold">Findings</h2>
                <p className="m-0 text-xs text-ink-2">
                  Press <kbd className="font-data">J</kbd>/<kbd className="font-data">K</kbd> to
                  step through them.
                </p>
              </div>
              <FindingsList
                issues={visibleIssues}
                sheetOrder={sheetOrder}
                onSelect={selectIssue}
                emptyText={
                  filter === 'needs_you' ? 'Nothing needs you in this file.' : 'No findings here.'
                }
              />
              {sheet ? (
                <RegionsSection
                  regions={sheetRegions}
                  canEdit={canEdit}
                  pending={toggleRegion.isPending}
                  onToggle={(region) =>
                    toggleRegion.mutate({ regionId: region.id, selected: !region.selected })
                  }
                />
              ) : null}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
