import { type Issue, type RawCell, type Worksheet } from '@wh/contracts';
import { Check, Lock } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { ErrorPanel, Skeleton } from '@/shared/ui/feedback';
import { colToLetters, parseRange, toRef } from './a1';
import { useSheetCells } from './api';
import { displayCell } from './cell-format';
import { anchorsFor, confidentialRows, indexFindings, needsYou } from './findings';

interface Props {
  fileVersionId: string;
  sheet: Worksheet;
  issues: readonly Issue[];
  selectedCell: string | null;
  selectedIssue: Issue | null;
  onSelectCell: (ref: string) => void;
  onSelectIssue: (issue: Issue) => void;
}

function GutterMark({ issues }: { issues: Issue[] }) {
  if (issues.some((i) => i.status === 'open' && i.severity === 'blocking'))
    return <span className="block size-2 rounded-full bg-critical" aria-label="Blocking finding" />;
  if (issues.some(needsYou))
    return (
      <span className="block size-2 rounded-full bg-attention" aria-label="Finding needs you" />
    );
  if (issues.some((i) => i.status === 'open'))
    return (
      <span className="block size-2 rounded-full border border-ink-3" aria-label="Information" />
    );
  return <Check size={11} strokeWidth={2.5} className="text-trace" aria-label="Decided" />;
}

/**
 * Screen 6 grid (UI_UX_GUIDELINES §4.6): mirrors Excel — column letters, row numbers, merged
 * cells — but quieter. Findings are marked in the row-number gutter and on their cells.
 */
export function SheetGrid({
  fileVersionId,
  sheet,
  issues,
  selectedCell,
  selectedIssue,
  onSelectCell,
  onSelectIssue,
}: Props) {
  const used = useMemo(
    () => (sheet.usedRange ? parseRange(sheet.usedRange) : null),
    [sheet.usedRange],
  );
  const cells = useSheetCells(fileVersionId, sheet.id, used);
  const sentinel = useRef<HTMLTableRowElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    const byRef = new Map<string, RawCell>();
    const merges = new Set<string>();
    const hiddenRows = new Set<number>();
    const hiddenCols = new Set<number>();
    let bottom = (used?.top ?? 1) - 1;
    for (const page of cells.data?.pages ?? []) {
      for (const cell of page.cells) byRef.set(cell.ref, cell);
      for (const merge of page.merges) merges.add(merge);
      for (const row of page.hiddenRows) hiddenRows.add(row);
      for (const col of page.hiddenCols) hiddenCols.add(col);
      const band = parseRange(page.range);
      if (band) bottom = Math.max(bottom, band.bottom);
    }
    // Merged areas: the top-left cell spans; the others are not rendered.
    const spans = new Map<string, { rowSpan: number; colSpan: number }>();
    const covered = new Set<string>();
    for (const merge of merges) {
      const rect = parseRange(merge);
      if (!rect || rect.top > bottom) continue;
      const lastRow = Math.min(rect.bottom, bottom);
      spans.set(toRef({ row: rect.top, col: rect.left }), {
        rowSpan: lastRow - rect.top + 1,
        colSpan: rect.right - rect.left + 1,
      });
      for (let r = rect.top; r <= lastRow; r += 1)
        for (let c = rect.left; c <= rect.right; c += 1)
          if (r !== rect.top || c !== rect.left) covered.add(toRef({ row: r, col: c }));
    }
    return { byRef, spans, covered, hiddenRows, hiddenCols, bottom };
  }, [cells.data, used]);

  const findings = useMemo(() => indexFindings(issues, sheet.name), [issues, sheet.name]);
  const locked = useMemo(() => confidentialRows(issues, sheet.name), [issues, sheet.name]);
  const focus = useMemo(
    () => new Set(selectedIssue ? anchorsFor(selectedIssue, sheet.name).cells : []),
    [selectedIssue, sheet.name],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = cells;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { root: scroller.current, rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const target = selectedCell ?? (selectedIssue ? [...focus][0] : undefined);
  useEffect(() => {
    if (!target) return;
    document
      .getElementById(`cell-${sheet.id}-${target}`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [target, sheet.id, data]);

  if (!used) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-ink-2">
        This sheet is empty.
      </div>
    );
  }
  if (cells.isError) {
    return (
      <div className="p-6">
        <ErrorPanel error={cells.error} title="This sheet couldn't be loaded" />
      </div>
    );
  }
  if (cells.isLoading) {
    return (
      <div className="flex flex-col gap-1.5 p-4" aria-label="Loading sheet">
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} className="h-6" />
        ))}
      </div>
    );
  }

  const columns = Array.from({ length: used.right - used.left + 1 }, (_, i) => used.left + i);
  const rows = Array.from({ length: data.bottom - used.top + 1 }, (_, i) => used.top + i);

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-auto">
      <table
        aria-label={`Sheet ${sheet.name}`}
        className="border-separate border-spacing-0 text-[12px]"
      >
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 h-6 w-14 min-w-14 border-b border-r border-rule bg-surface-sunken" />
            {columns.map((col) => (
              <th
                key={col}
                scope="col"
                className={`sticky top-0 z-20 h-6 border-b border-r border-rule bg-surface-sunken px-2 text-center font-data text-[11px] font-normal text-ink-3 ${
                  data.hiddenCols.has(col) ? 'w-6 min-w-6 max-w-6' : 'min-w-[84px]'
                }`}
              >
                {colToLetters(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rowIssues = findings.byRow.get(row);
            const hidden = data.hiddenRows.has(row);
            const confidential = locked.has(row);
            const muted = hidden || confidential;
            return (
              <tr key={row} className={muted ? 'text-ink-3' : ''}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 h-7 border-b border-r border-rule bg-surface-sunken px-1.5 font-data text-[11px] font-normal text-ink-3"
                >
                  <span className="flex items-center justify-between gap-1">
                    {rowIssues ? (
                      <button
                        type="button"
                        onClick={() => onSelectIssue(rowIssues[0]!)}
                        className="flex size-4 items-center justify-center rounded-sm hover:bg-canvas"
                        aria-label={`Row ${row}: ${rowIssues.length} finding${rowIssues.length === 1 ? '' : 's'}`}
                      >
                        <GutterMark issues={rowIssues} />
                      </button>
                    ) : (
                      <span className="size-4" />
                    )}
                    <span className="flex items-center gap-0.5">
                      {muted ? (
                        <Lock
                          size={10}
                          aria-label={confidential ? 'Confidential row' : 'Hidden row'}
                        />
                      ) : null}
                      {row}
                    </span>
                  </span>
                </th>
                {columns.map((col) => {
                  const ref = toRef({ row, col });
                  if (data.covered.has(ref)) return null;
                  const cell = data.byRef.get(ref);
                  const shown = displayCell(cell);
                  const span = data.spans.get(ref);
                  const cellIssues = findings.byCell.get(ref);
                  const selected = selectedCell === ref;
                  const focused = focus.has(ref);
                  const tone = cellIssues?.some(needsYou)
                    ? 'bg-attention-wash'
                    : cellIssues?.some((i) => i.status === 'open')
                      ? 'bg-accent-wash/50'
                      : 'bg-surface';
                  return (
                    <td
                      key={col}
                      id={`cell-${sheet.id}-${ref}`}
                      rowSpan={span?.rowSpan}
                      colSpan={span?.colSpan}
                      aria-selected={selected}
                      onClick={() => onSelectCell(ref)}
                      title={shown.text.length > 24 ? shown.text : undefined}
                      className={`relative h-7 max-w-[320px] cursor-cell overflow-hidden text-ellipsis whitespace-nowrap border-b border-r border-rule px-2 ${tone} ${
                        shown.kind === 'number' ? 'text-right font-data' : ''
                      } ${shown.kind === 'error' ? 'font-data text-critical' : ''} ${muted ? 'line-through' : ''} ${
                        data.hiddenCols.has(col) ? 'max-w-6 text-transparent' : ''
                      } ${
                        selected
                          ? 'outline-2 -outline-offset-2 outline-accent'
                          : focused
                            ? 'outline-2 -outline-offset-2 outline-attention'
                            : ''
                      } ${span && span.rowSpan > 1 ? 'align-top' : ''}`}
                    >
                      {shown.text}
                      {cell?.comment ? (
                        <span
                          aria-label="Has a comment"
                          className="absolute right-0 top-0 size-0 border-l-[6px] border-t-[6px] border-l-transparent border-t-attention"
                        />
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {hasNextPage ? (
            <tr ref={sentinel}>
              <td colSpan={columns.length + 1} className="px-3 py-2 text-ink-2">
                Loading more rows…
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
